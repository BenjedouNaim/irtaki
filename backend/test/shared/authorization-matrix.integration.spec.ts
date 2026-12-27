import { fixtureToken, signInFixture } from './firebase-fixtures';
/** Exercise each role and endpoint with real credentials from the test provider. */
import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import { AppModule } from '../../src/app.module';
import { UserRole } from '../../src/modules/identity/domain/user-role.enum';
import { ErrorEnvelope } from '../../src/shared/filters/http-exception.filter';
import {
  AUTHORIZATION_MATRIX,
  EndpointAuthz,
  Role,
  ROLES,
  endpointOf,
  isAllowed,
  isScoped,
} from './authorization-matrix';
import { purgeNotificationLog, stopScheduledJobs } from './scheduled-jobs';

const EMAIL_DOMAIN = '@test-authz-matrix.com';
const GROUP_PREFIX = 'F-TEST-02 authz';

const TIMEZONE = 'Africa/Tunis';

/**
 * SA §14 / NFR-20 — every authorization failure answers with one masked
 * result: the same status, the same machine-readable code, and the same
 * human-readable message, whichever layer refused.
 *
 * The `message` is asserted here as of ISS #137. It previously was not, and
 * that omission is exactly what let the defect stand: the route-specific
 * ScopeGuards raised the Arabic message below, while `RolesGuard` and the
 * use-case-level scope checks in Groups, Memberships and Enrollment raised a
 * bare `ForbiddenException`, which the global filter rendered with NestJS's
 * English default `'Forbidden'`. So whether a refused caller saw Arabic or
 * English depended on which layer refused — invisible from the outside, and
 * in an Arabic-only product (UF §31/§33) a user-visible defect.
 *
 * The filter now substitutes the Arabic default whenever a thrower supplied
 * no message of its own, so this assertion holds for every cell and no new
 * bare throw can regress it.
 */
const UNIFORM_403 = {
  statusCode: 403,
  error: 'SCOPE_DENIED',
  message: 'ليس لديك صلاحية للوصول إلى هذا المورد',
};

type Variant = 'owner' | 'foreign';

interface Actor {
  userId: string;
  email: string;
  accessToken: string;
  role: Role;
}

/** One complete, self-consistent group: staff, a student, an applicant. */
interface Side {
  groupId: string;
  teacher: Actor;
  student: Actor;
  membershipId: string;
  /** A `User` holding a Pending join request on this side's group. */
  applicant: Actor;
}

interface Plan {
  path: string;
  body?: Record<string, unknown>;
  actor?: Actor;
}

function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function isoDay(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return js === 0 ? 7 : js;
}

function shift(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

describe('APIS §6.1 authorization matrix (F-TEST-02 / TS §36)', () => {
  jest.setTimeout(900_000);

  let app: INestApplication<App>;
  let dataSource: DataSource;

  /** The last password-reset token the (mocked) mailer was handed. */

  const today = todayIn(TIMEZONE);
  const todayIsoDay = isoDay(today);
  /** Any weekday that is *not* today — daily reports are blocked on the
   *  group's recitation day (E-05 / VR-12), so side A must not recite today. */
  const otherIsoDay = todayIsoDay === 7 ? 1 : todayIsoDay + 1;
  const longAgo = shift(today, -120);

  let admin: Actor;
  /** When the suite started, so its own audit trail can be removed again. */
  let suiteStartedAt: Date;
  let sideA: Side;
  let sideB: Side;
  /** The device the `owner` cell deletes — one per role. */
  const ownDevices = new Map<Role, string>();
  /**
   * A second, never-deleted device belonging to the same `owner` actor: the
   * resource the wrong-scope caller reaches for, so the 403 is caused by the
   * caller not owning it and not by the row having already gone.
   */
  const probeDevices = new Map<Role, string>();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
    // TS §31's five crons are live in a real AppModule boot. Their
    // evaluators sweep this suite's fixtures on the next tick and write
    // notification_log rows against users it is about to delete, which
    // fails this suite and every suite behind it on the shared database.
    stopScheduledJobs(app);

    dataSource = app.get(DataSource);
    await cleanDatabase();

    // The seeded Supervisor is not this suite's user and therefore survives
    // `cleanDatabase`, but the AuditEntry rows this suite makes it write
    // (LOGIN per FR-AUTH-07, GROUP_CREATED, STAFF_REASSIGNED) must not
    // outlive the run — `GET /audit` is itself an endpoint under test.
    suiteStartedAt = new Date();
    admin = await loginSeededAdmin();
    sideA = await buildSide('a');
    sideB = await buildSide('b');

    for (const role of ROLES) {
      const owner = actorFor(role, 'owner');
      ownDevices.set(role, await createDevice(owner));
      probeDevices.set(role, await createDevice(owner));
    }
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await cleanDatabase();
      if (admin && suiteStartedAt) {
        await dataSource.query(
          `DELETE FROM audit_entries
           WHERE actor_id = $1 AND occurred_at >= $2`,
          [admin.userId, suiteStartedAt],
        );
      }
    }
    await app.close();
  });

  // ───────────────────────────── fixtures ──────────────────────────────

  /**
   * Removes only what this suite creates: users at `EMAIL_DOMAIN` and groups
   * named with `GROUP_PREFIX`. Both are bound as parameters — nothing here
   * is spliced into SQL text (TS §36).
   */
  async function cleanDatabase(): Promise<void> {
    const emailLike = `%${EMAIL_DOMAIN}`;
    const nameLike = `${GROUP_PREFIX}%`;
    const USERS = 'SELECT id FROM users WHERE email LIKE $1';
    const GROUPS = 'SELECT id FROM groups WHERE name LIKE $2';
    const MEMBERSHIPS = `SELECT id FROM memberships
       WHERE user_id IN (${USERS}) OR group_id IN (${GROUPS})`;
    const both = [emailLike, nameLike];

    await dataSource.query(
      `DELETE FROM coverage_intervals WHERE coverage_id IN (
         SELECT id FROM memorization_coverage
         WHERE membership_id IN (${MEMBERSHIPS}))`,
      both,
    );
    for (const table of [
      'weekly_reports',
      'daily_reports',
      'payment_records',
      'memorization_coverage',
    ]) {
      await dataSource.query(
        `DELETE FROM ${table} WHERE membership_id IN (${MEMBERSHIPS})`,
        both,
      );
    }
    await dataSource.query(
      `DELETE FROM onboarding_registrations WHERE user_id IN (${USERS})`,
      [emailLike],
    );
    await dataSource.query(
      `DELETE FROM memberships
       WHERE user_id IN (${USERS}) OR group_id IN (${GROUPS})`,
      both,
    );
    await dataSource.query(
      `DELETE FROM join_request_ahzab WHERE join_request_id IN (
         SELECT id FROM join_requests
         WHERE user_id IN (${USERS}) OR group_id IN (${GROUPS}))`,
      both,
    );
    await dataSource.query(
      `DELETE FROM join_requests
       WHERE user_id IN (${USERS}) OR group_id IN (${GROUPS})`,
      both,
    );
    await dataSource.query(
      `DELETE FROM audit_entries
       WHERE actor_id IN (${USERS}) OR target_id IN (${GROUPS})`,
      both,
    );
    await dataSource.query(
      `DELETE FROM groups
       WHERE name LIKE $2
          OR teacher_id IN (${USERS})`,
      both,
    );
    for (const table of [
      'notification_log',
      'notification_preferences',
      'device_tokens',
    ]) {
      await dataSource.query(
        `DELETE FROM ${table} WHERE user_id IN (${USERS})`,
        [emailLike],
      );
    }
    // DBT-17 holds ON DELETE RESTRICT references to these users.
    await purgeNotificationLog(dataSource);
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', [
      emailLike,
    ]);
  }

  /**
   * INV-02 / DB-UQ-08 keep the Supervisor a singleton, so the suite adopts the
   * seeded one rather than creating a second (SRS §14.2: an Supervisor "may not
   * create another Supervisor").
   */
  async function loginSeededAdmin(): Promise<Actor> {
    const rows: Array<{ id: string; email: string }> = await dataSource.query(
      "SELECT id, email FROM users WHERE role = 'Supervisor' AND supervisor_scope = 'Both' LIMIT 1",
    );
    const accessToken = await login(rows[0].email);
    return {
      userId: rows[0].id,
      email: rows[0].email,
      accessToken,
      role: 'Supervisor',
    };
  }

  async function login(email: string): Promise<string> {
    const res = await signInFixture(app, email);
    return (res.body as { access_token: string }).access_token;
  }

  async function register(
    role: Role,
    label: string,
  ): Promise<{ userId: string; email: string }> {
    const email = `${label}-${uuidv7()}${EMAIL_DOMAIN}`;
    const res = await signInFixture(app, email, TIMEZONE);
    const userId = (res.body as { id: string }).id;
    if (role !== 'User') {
      await dataSource.query(
        'UPDATE users SET role = $1, full_name = $2, gender = $3 WHERE id = $4',
        [role, `${role} ${label}`, 'Male', userId],
      );
    }
    return { userId, email };
  }

  async function makeActor(role: Role, label: string): Promise<Actor> {
    const { userId, email } = await register(role, label);
    return { userId, email, accessToken: await login(email), role };
  }

  async function createGroup(
    teacherId: string,
    recitationDay: number,
  ): Promise<string> {
    const groupId = uuidv7();
    await dataSource.query(
      `INSERT INTO groups (
         id, name, gender, recitation_day, enrollment_status,
         lifecycle_state, teacher_id,  created_by,
         created_at, updated_at
       ) VALUES ($1, $2, 'Male', $3, 'Open', 'Active', $4, $4, now(), now())`,
      [groupId, `${GROUP_PREFIX} ${uuidv7()}`, recitationDay, teacherId],
    );
    return groupId;
  }

  /** An Active membership with the seeded coverage row DS-01 creates. */
  async function enrol(userId: string, groupId: string): Promise<string> {
    const membershipId = uuidv7();
    await dataSource.query(
      `INSERT INTO memberships (id, user_id, group_id, state, started_at)
       VALUES ($1, $2, $3, 'Active', $4::date)`,
      [membershipId, userId, groupId, longAgo],
    );
    await dataSource.query(
      `INSERT INTO memorization_coverage (id, membership_id, ahzab_completed)
       VALUES ($1, $2, 0)`,
      [uuidv7(), membershipId],
    );
    return membershipId;
  }

  async function buildSide(label: 'a' | 'b'): Promise<Side> {
    const teacher = await makeActor('Teacher', `teacher-${label}`);
    const groupId = await createGroup(teacher.userId, otherIsoDay);
    const student = await makeActor('Student', `student-${label}`);
    const membershipId = await enrol(student.userId, groupId);
    const applicant = await makeActor('User', label + '-user');
    return {
      groupId,
      teacher,
      student,
      membershipId,
      applicant,
    };
  }

  async function createDevice(owner: Actor): Promise<string> {
    const res = await send('POST', '/devices', owner.accessToken, {
      token: `authz-device-${uuidv7()}`,
      platform: 'iOS',
    }).expect(HttpStatus.OK);
    return (res.body as { data: { id: string } }).data.id;
  }

  // ───────────────────────────── actors ────────────────────────────────

  /**
   * The caller for a cell. `owner` is the legitimate holder of side A's
   * resources; `foreign` is the *same role*, equally valid, but staffing /
   * owning side B — TS §36's "a different, otherwise-valid staff member of a
   * different group", never merely "some other role".
   */
  function actorFor(role: Role, variant: Variant): Actor {
    const side = variant === 'owner' ? sideA : sideB;
    switch (role) {
      case 'Supervisor':
        return admin;
      case 'Teacher':
        return side.teacher;

      case 'Student':
        return side.student;
      case 'User':
        return side.applicant;
    }
  }

  /**
   * The caller for a cell, after any plan-level override. `DELETE /devices/{id}`
   * is "own" for all five roles and DB-UQ-08 forbids a second Supervisor, so the
   * Supervisor's wrong-scope caller there is a different *user* rather than a
   * same-role peer; every other wrong-scope caller in the suite is same-role.
   */
  function callerFor(
    endpoint: EndpointAuthz,
    role: Role,
    variant: Variant,
    plan: Plan,
  ): Actor {
    if (plan.actor) {
      return plan.actor;
    }
    if (
      variant === 'foreign' &&
      role === 'Supervisor' &&
      endpoint.api === 'API-049'
    ) {
      return sideB.teacher;
    }
    return actorFor(role, variant);
  }

  // ───────────────────────────── requests ──────────────────────────────

  function send(
    method: string,
    path: string,
    token: string | null,
    body?: Record<string, unknown>,
  ): request.Test {
    const server = app.getHttpServer();
    const url = `/api/v1${path}`;
    let test: request.Test;
    switch (method) {
      case 'GET':
        test = request(server).get(url);
        break;
      case 'POST':
        test = request(server).post(url);
        break;
      case 'PATCH':
        test = request(server).patch(url);
        break;
      case 'DELETE':
        test = request(server).delete(url);
        break;
      default:
        throw new Error(`Unsupported method ${method}`);
    }
    if (token) {
      test = test.set('Authorization', `Bearer ${token}`);
    }
    return body === undefined ? test : test.send(body);
  }

  /**
   * Builds the request for one cell. `variant` picks whose resource is
   * named only where a *fresh* one is needed (writes that cannot repeat);
   * everything else always names side A's resource, so a `foreign` caller
   * is genuinely reaching across a group boundary and a denied role is
   * genuinely reaching for a resource that exists.
   */
  async function planFor(
    api: string,
    role: Role,
    variant: Variant,
  ): Promise<Plan> {
    const allowed =
      variant === 'owner' && isAllowed(endpointOf(api).cells[role]);
    switch (api) {
      case 'API-001':
        return {
          path: '/auth/google',
          body: {
            id_token: fixtureToken(`reg-${uuidv7()}${EMAIL_DOMAIN}`),
            timezone: TIMEZONE,
          },
        };
      case 'API-007':
        return { path: '/me' };
      case 'API-008':
        return { path: '/me', body: { timezone: TIMEZONE } };
      case 'API-009':
        return { path: '/me/dashboard' };
      case 'API-010':
        return { path: '/groups' };
      case 'API-012':
        return { path: `/groups/${sideA.groupId}` };
      case 'API-013':
        return {
          path: '/groups',
          body: {
            name: `${GROUP_PREFIX} created ${uuidv7()}`,
            gender: 'Male',
            recitation_day: otherIsoDay,
            teacher_id: sideA.teacher.userId,
          },
        };
      case 'API-014':
        return {
          path: `/groups/${allowed ? await throwawayGroup() : sideA.groupId}`,
          body: { name: `${GROUP_PREFIX} renamed ${uuidv7()}` },
        };
      case 'API-016':
        return {
          path: `/groups/${allowed ? await throwawayGroup() : sideA.groupId}/staff`,
          body: { teacher_id: sideB.teacher.userId },
        };
      case 'API-017':
        return {
          path: `/groups/${allowed ? await throwawayGroup() : sideA.groupId}/lifecycle`,
          body: { lifecycle_state: 'Archived' },
        };
      case 'API-018':
        return {
          path: `/groups/${allowed ? await throwawayGroup() : sideA.groupId}`,
        };
      case 'API-025':
        return { path: '/memberships/mine' };
      case 'API-026':
        return { path: `/groups/${sideA.groupId}/memberships` };
      case 'API-027':
        return {
          path: `/memberships/${
            allowed ? await throwawayMembership() : sideA.membershipId
          }`,
        };
      case 'API-041':
        return { path: '/me/progress' };
      case 'API-042':
        return { path: `/memberships/${sideA.membershipId}/progress` };
      case 'API-043':
        return { path: '/quran/surahs' };
      case 'API-044':
        return { path: '/quran/hizb-boundaries' };
      case 'API-048':
        return {
          path: '/devices',
          body: { token: `authz-device-${uuidv7()}`, platform: 'iOS' },
        };
      case 'API-049': {
        const deviceId =
          variant === 'owner'
            ? (ownDevices.get(role) as string)
            : (probeDevices.get(role) as string);
        return { path: `/devices/${deviceId}` };
      }
      case 'API-050':
        return { path: '/me/notification-preferences' };
      case 'API-051':
        return {
          path: '/me/notification-preferences',
          body: { category: 'N-08', muted: true },
        };
      case 'API-052': {
        const target = allowed
          ? await register('User', 'promote')
          : sideA.applicant;
        if (allowed) {
          await dataSource.query(
            `INSERT INTO onboarding_registrations (user_id,existing_student,first_name,last_name,gender,birth_date,phone_number,occupation,country_code,city,old_coverage,program_coverage,memorization_direction) VALUES ($1,false,'محمد','التونسي','Male','2000-01-01','+21620123456','طالب','TN','تونس','{}','{}','forward')`,
            [target.userId],
          );
        }
        return {
          path: `/users/${target.userId}/role`,
          body: { role: 'Teacher' },
        };
      }
      case 'API-053':
        return { path: '/users' };
      default:
        throw new Error(`No request plan declared for ${api}`);
    }
  }

  /** A group nothing references — safe to rename, archive, restaff, delete. */
  async function throwawayGroup(): Promise<string> {
    return createGroup(sideA.teacher.userId, otherIsoDay);
  }

  /** A membership that exists only to be terminated (BR-05 cascade). */
  async function throwawayMembership(): Promise<string> {
    const student = await makeActor('Student', 'terminable');
    return enrol(student.userId, await throwawayGroup());
  }

  // ─────────────────────────── the runner ──────────────────────────────

  /**
   * The API-049 `foreign` caller for the Supervisor is a different *user*, not a
   * different Supervisor, because DB-UQ-08 makes the Supervisor a singleton. Every
   * other wrong-scope caller in the suite is same-role by construction.
   */
  function foreignLabel(endpoint: EndpointAuthz, role: Role): string {
    if (endpoint.api === 'API-049' && role === 'Supervisor') {
      return 'a different user (DB-UQ-08 allows only one Supervisor)';
    }
    return `a different, otherwise-valid ${role} of another group`;
  }

  async function expectUniform403(
    endpoint: EndpointAuthz,
    role: Role,
    variant: Variant,
  ): Promise<void> {
    const plan = await planFor(endpoint.api, role, variant);
    const res = await send(
      endpoint.method,
      plan.path,
      callerFor(endpoint, role, variant, plan).accessToken,
      plan.body,
    );
    expect({
      cell: `${endpoint.api} × ${role} (${variant})`,
      status: res.status,
      error: (res.body as ErrorEnvelope).error,
      message: (res.body as ErrorEnvelope).message,
    }).toEqual({
      cell: `${endpoint.api} × ${role} (${variant})`,
      status: HttpStatus.FORBIDDEN,
      error: UNIFORM_403.error,
      // ISS #137: asserted on every refused cell, not just the status and
      // code. This is the assertion that would have caught an English
      // 'Forbidden' reaching an Arabic-only UI.
      message: UNIFORM_403.message,
    });
    // NFR-20 / TS §36 "Error envelope leakage": the masked 403 carries the
    // envelope and nothing else — no stack, no SQL, no file path, and above
    // all nothing that would distinguish "wrong role" from "wrong scope"
    // from "does not exist".
    expect(Object.keys(res.body as object).sort()).toEqual([
      'correlationId',
      'error',
      'message',
      'statusCode',
    ]);
  }

  async function expectSuccess(
    endpoint: EndpointAuthz,
    role: Role,
    expectedStatus: number,
  ): Promise<request.Response> {
    const plan = await planFor(endpoint.api, role, 'owner');
    const res = await send(
      endpoint.method,
      plan.path,
      callerFor(endpoint, role, 'owner', plan).accessToken,
      plan.body,
    );
    if (endpoint.api === 'API-051') {
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ error: 'ACCOUNT_CRITICAL_CATEGORY' });
      return res;
    }
    // The failing body is folded into the assertion so a red cell reports
    // *why* the endpoint refused, not just the number it refused with.
    expect({
      cell: `${endpoint.api} × ${role}`,
      status: res.status,
      body: res.status >= 400 ? (res.body as unknown) : undefined,
    }).toEqual({
      cell: `${endpoint.api} × ${role}`,
      status: expectedStatus,
      body: undefined,
    });
    return res;
  }

  describe.each(
    AUTHORIZATION_MATRIX.map(
      (endpoint) =>
        [`${endpoint.api} ${endpoint.method} ${endpoint.path}`, endpoint] as [
          string,
          EndpointAuthz,
        ],
    ),
  )('%s', (_label, endpoint) => {
    it(`APIS §6.1 row: ${endpoint.matrixRow}`, () => {
      const columns = endpoint.matrixRow
        .split('|')
        .slice(-ROLES.length)
        .map((column) => column.trim());

      expect(columns).toEqual(ROLES.map((role) => endpoint.cells[role]));
    });

    for (const role of ROLES) {
      const cell = endpoint.cells[role];
      const deviation = endpoint.deviation?.[role];

      if (deviation) {
        it(`${role} → ${deviation.observed} — DOCUMENTED DEVIATION from §6.1 "${cell}": ${deviation.reason}`, async () => {
          const plan = await planFor(endpoint.api, role, 'owner');
          const res = await send(
            endpoint.method,
            plan.path,
            callerFor(endpoint, role, 'owner', plan).accessToken,
            plan.body,
          );
          expect(res.status).toBe(deviation.observed);
          if (deviation.assertEmptyData) {
            expect((res.body as { data: unknown[] }).data).toEqual([]);
          }
        });
        continue;
      }

      if (!isAllowed(cell)) {
        it(`${role} → 403 (${cell})`, async () => {
          await expectUniform403(endpoint, role, 'owner');
        });
        continue;
      }

      it(`${role} → ${endpoint.successStatus} (§6.1 says "${cell}")`, async () => {
        await expectSuccess(endpoint, role, endpoint.successStatus);
      });

      if (isScoped(cell) && endpoint.scope === 'resource') {
        it(`${role} → 403 when the caller is ${foreignLabel(endpoint, role)} (§6.1 "${cell}", TS §36 ScopeGuard row)`, async () => {
          await expectUniform403(endpoint, role, 'foreign');
        });
      }
    }
  });

  // ───────────── the two inverted exclusions, stated apart ─────────────

  /**
   * The single easiest thing in this system to get backwards. Both
   * directions are asserted for each pair, in the same test file, with the
   * excluded role named in capitals — a swap makes *both* halves fail.
   */
  describe('Suite coverage', () => {
    it('has one entry per active baseline route', () => {
      const ids = AUTHORIZATION_MATRIX.map((e) => e.api);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBe(24);
    });
    it('gives every resource-id route a same-role wrong-scope case, and names the cells that cannot have one', () => {
      const covered: string[] = [];
      const notExpressible: string[] = [];
      for (const endpoint of AUTHORIZATION_MATRIX) {
        for (const role of ROLES) {
          if (!isScoped(endpoint.cells[role])) continue;
          const cell = `${endpoint.api} × ${role}`;
          (endpoint.scope === 'resource' ? covered : notExpressible).push(cell);
        }
      }

      // Every "(g)" / "own" cell on a route that names a resource id gets the
      // pair TS §36 asks for: legitimate owner 2xx, same-role wrong-scope 403.
      expect(covered).toEqual([
        'API-012 × Teacher',
        'API-012 × Student',
        'API-026 × Teacher',
        'API-042 × Teacher',
        'API-049 × Supervisor',
        'API-049 × Teacher',
        'API-049 × Student',
        'API-049 × User',
      ]);

      // The rest cannot have a wrong-scope caller at all, and the reason is
      // structural rather than an omission: a `/me/…` route makes the caller
      // *be* the scope (no path names another user's resource), and a list
      // route applies scope as the repository's WHERE clause (TS §15.2), so
      // every allowed caller gets 2xx over a different row set and there is
      // no 403 to assert. Row sets are asserted by the per-feature suites.
      expect(notExpressible).toEqual([
        'API-010 × Teacher',
        'API-010 × Student',
        'API-025 × Student',
        'API-041 × Student',
        'API-048 × Supervisor',
        'API-048 × Teacher',
        'API-048 × Student',
        'API-048 × User',
        'API-050 × Supervisor',
        'API-050 × Teacher',
        'API-050 × Student',
        'API-050 × User',
        'API-051 × Supervisor',
        'API-051 × Teacher',
        'API-051 × Student',
        'API-051 × User',
      ]);
      for (const cell of notExpressible) {
        expect(['own', 'list']).toContain(
          endpointOf(cell.split(' × ')[0]).scope,
        );
      }
    });
  });

  describe('Unauthenticated access (AuthGuard, before any role check)', () => {
    it.each(
      AUTHORIZATION_MATRIX.filter((e) => !e.isPublic).map(
        (e) => [`${e.api} ${e.method} ${e.path}`, e] as [string, EndpointAuthz],
      ),
    )('%s → 401 with no Authorization header', async (_label, endpoint) => {
      const plan = await planFor(endpoint.api, 'Supervisor', 'owner');
      const res = await send(endpoint.method, plan.path, null, plan.body);
      expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
    });

    it.each(
      AUTHORIZATION_MATRIX.filter((e) => e.isPublic).map(
        (e) => [`${e.api} ${e.method} ${e.path}`, e] as [string, EndpointAuthz],
      ),
    )(
      '%s → reachable anonymously (§6.1 "✓ (anon. before login)")',
      async (_label, endpoint) => {
        const plan = await planFor(endpoint.api, 'User', 'owner');
        const res = await send(endpoint.method, plan.path, null, plan.body);
        expect(res.status).toBe(endpoint.successStatus);
      },
    );
  });

  /** Kept honest: the enum the suite iterates is the system's own. */
  it('iterates exactly the five roles UserRole declares', () => {
    expect([...ROLES].sort()).toEqual(Object.values(UserRole).sort());
  });
});
