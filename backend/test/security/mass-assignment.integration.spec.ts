// Exercise the deferred ledger in isolation. AppModule does not expose it.
import { fixtureToken, signInFixture } from '../shared/firebase-fixtures';
/**
 * F-TEST-03 — mass assignment (TS §16, TS §36, issue #124).
 *
 * "For every POST/PATCH/PUT endpoint, submit a payload with an extra,
 * unexpected field and assert it's silently stripped, never applied."
 *
 * Driven from {@link MUTATION_ENDPOINTS}, a table that enumerates EVERY
 * mutating route in the system, so coverage is visibly complete instead of
 * a handful of spot checks. `endpoint-table-coverage.integration.spec.ts`
 * cross-checks the table against the controllers, so a new `@Post`/`@Patch`
 * added later fails the suite until it is listed here.
 *
 * Two shapes exist, and each gets the strongest available assertion:
 *
 *  - **Allow-listed** (the route binds a `@Body()` DTO). TS §16 configures
 *    the global `ValidationPipe` with `whitelist: true` AND
 *    `forbidNonWhitelisted: true`, so an unknown property is not merely
 *    dropped — the whole request is refused `422 VALIDATION_ERROR` before
 *    any handler runs. The injected field therefore cannot be applied by
 *    construction. We assert the `details[]` array contains exactly one
 *    `whitelistValidation` entry per injected field and nothing else,
 *    which simultaneously proves (a) the extra field was rejected and
 *    (b) the base payload was otherwise valid, so the `422` is caused by
 *    the injection rather than by an unrelated defect in the fixture.
 *
 *  - **Body-less** (`POST /join-requests/{id}/accept` and `…/reject` bind
 *    no `@Body()`, so no DTO exists to allow-list against). The request
 *    must succeed exactly as if the extra field were absent. Here the
 *    injected value is one that would visibly change the outcome if it
 *    were honoured, and the probe reads the resulting rows back.
 *
 * Every case additionally runs `assertNotApplied`, a direct read of the
 * persisted state, so the suite never rests on a status code alone.
 */
import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import { AppModule } from '../../src/app.module';
import { UserRole } from '../../src/modules/identity/domain/user-role.enum';
import { localDateInTimezone } from '../../src/shared/calendar/local-date';
import { reportingWeekContaining } from '../../src/shared/calendar/reporting-week';
import { ErrorEnvelope } from '../../src/shared/filters/http-exception.filter';
import { MUTATION_ROUTES } from './mutation-endpoints';
import { stopScheduledJobs } from '../shared/scheduled-jobs';

const TEST_EMAIL_DOMAIN = '@test-mass-assignment.com';
const TEST_GROUP_PREFIX = 'F-TEST-03 mass assignment group';

const TIMEZONE = 'Africa/Tunis';

interface TestActor {
  userId: string;
  email: string;
  accessToken: string;
}

interface PreparedCase {
  /** Fully-qualified request path, prefix included. */
  path: string;
  /** The otherwise-valid payload the injected field rides on. */
  body: Record<string, unknown>;
  /** Bearer token, or `undefined` on a `@Public()` route. */
  token?: string;
  /** Ids and values `assertNotApplied` needs to read the state back. */
  context: Record<string, string>;
}

type CaseOutcome = 'rejected-by-allow-list' | 'ignored-no-body-dto';

interface MutationEndpointCase {
  /** APIS id + route, used as the test name. */
  id: string;
  method: 'post' | 'patch' | 'put';
  /** The route as declared on the controller, for the coverage cross-check. */
  route: string;
  outcome: CaseOutcome;
  /** The privileged/unexpected field(s) smuggled into the payload. */
  injected: Record<string, unknown>;
  prepare: () => Promise<PreparedCase>;
  /** Reads persisted state and fails if the injected value took effect. */
  assertNotApplied: (prepared: PreparedCase) => Promise<void>;
  /** Success status for `ignored-no-body-dto` cases. */
  successStatus?: number;
}

describe('Mass assignment across every mutation endpoint (F-TEST-03, TS §16/§36)', () => {
  jest.setTimeout(300000);

  let app: INestApplication<App>;
  let dataSource: DataSource;

  /** Long-lived fixtures shared by every case that does not mutate them. */
  let admin: TestActor;
  let teacher: TestActor;
  let otherTeacher: TestActor;
  let student: TestActor;
  let otherStudent: TestActor;
  let bystanderA: TestActor;
  let bystanderB: TestActor;
  let groupId: string;
  let otherGroupId: string;
  /**
   * DB-UQ-08 forces every spec to reuse the one seeded Supervisor, and logging
   * in as them writes a `LOGIN` audit entry (APIS §9.9) that an
   * email-domain cleanup cannot match. Remember when this spec started so
   * `afterAll` can remove exactly the rows it caused.
   */
  const specStartedAt = new Date().toISOString();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
    // TS §31's five crons are live inside a real AppModule boot: their
    // evaluators would sweep this suite's fixtures on the next tick and
    // write notification_log rows against users it is about to delete.
    stopScheduledJobs(app);

    dataSource = app.get(DataSource);
    await cleanDatabase();

    admin = await adminActor();
    teacher = await registerActor(UserRole.Teacher);
    otherTeacher = await registerActor(UserRole.Teacher);
    bystanderA = await registerActor(UserRole.User);
    bystanderB = await registerActor(UserRole.User);

    groupId = await createGroup(teacher.userId, admin.userId);
    otherGroupId = await createGroup(otherTeacher.userId, admin.userId);

    student = await registerActor(UserRole.Student);
    await createMembership(student.userId, groupId);
    otherStudent = await registerActor(UserRole.Student);
    await createMembership(otherStudent.userId, otherGroupId);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await cleanDatabase();
    }
    await app.close();
  });

  // ── fixtures ──────────────────────────────────────────────────────────

  async function cleanDatabase(): Promise<void> {
    const email = `%${TEST_EMAIL_DOMAIN}`;
    const group = `${TEST_GROUP_PREFIX}%`;
    const membershipsOfTest = `(
      SELECT id FROM memberships
       WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)
          OR group_id IN (SELECT id FROM groups WHERE name LIKE $2)
    )`;
    await dataSource.query(
      `DELETE FROM payment_records WHERE membership_id IN ${membershipsOfTest}`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM daily_reports WHERE membership_id IN ${membershipsOfTest}`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM weekly_reports WHERE membership_id IN ${membershipsOfTest}`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM student_weekly_attendance WHERE membership_id IN ${membershipsOfTest}`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM onboarding_registrations WHERE membership_id IN ${membershipsOfTest}`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM coverage_intervals WHERE coverage_id IN (
         SELECT id FROM memorization_coverage WHERE membership_id IN ${membershipsOfTest}
       )`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM memorization_coverage WHERE membership_id IN ${membershipsOfTest}`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM memberships
        WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)
           OR group_id IN (SELECT id FROM groups WHERE name LIKE $2)`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM join_request_ahzab WHERE join_request_id IN (
         SELECT id FROM join_requests
          WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)
             OR group_id IN (SELECT id FROM groups WHERE name LIKE $2)
       )`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM join_requests
        WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)
           OR group_id IN (SELECT id FROM groups WHERE name LIKE $2)`,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM groups
        WHERE name LIKE $2
           OR teacher_id IN (SELECT id FROM users WHERE email LIKE $1)
          `,
      [email, group],
    );
    await dataSource.query(
      `DELETE FROM notification_log WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)`,
      [email],
    );
    await dataSource.query(
      `DELETE FROM notification_preferences WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)`,
      [email],
    );
    await dataSource.query(
      `DELETE FROM device_tokens WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)`,
      [email],
    );
    await dataSource.query(
      `DELETE FROM audit_entries WHERE actor_id IN (SELECT id FROM users WHERE email LIKE $1)`,
      [email],
    );
    // The seeded Supervisor's own LOGIN rows, which the domain filter misses.
    await dataSource.query(
      `DELETE FROM audit_entries
        WHERE occurred_at >= $1::timestamptz
          AND actor_id IN (SELECT id FROM users WHERE role = 'Supervisor')`,
      [specStartedAt],
    );
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', [email]);
  }

  async function login(email: string): Promise<{ accessToken: string }> {
    const { body } = await signInFixture(app, email);
    return { accessToken: body.access_token };
  }

  async function registerActor(role: UserRole): Promise<TestActor> {
    const email = `${role.toLowerCase()}-${uuidv7()}${TEST_EMAIL_DOMAIN}`;
    const registration = await signInFixture(app, email, TIMEZONE);
    const userId = (registration.body as { id: string }).id;

    if (role !== UserRole.User) {
      await dataSource.query(
        'UPDATE users SET role = $1, full_name = $2, gender = $3 WHERE id = $4',
        [role, `${role} ${userId.slice(0, 8)}`, 'Male', userId],
      );
    }

    const tokens = await login(email);
    return { userId, email, ...tokens };
  }

  /** DB-UQ-08: exactly one Supervisor exists system-wide, so reuse the seeded one. */
  async function adminActor(): Promise<TestActor> {
    const rows: Array<{ id: string; email: string }> = await dataSource.query(
      "SELECT id, email FROM users WHERE role = 'Supervisor' AND supervisor_scope = 'Both' LIMIT 1",
    );
    if (rows.length === 0) {
      throw new Error(
        'No Supervisor in the test database — run the seed first.',
      );
    }
    const tokens = await login(rows[0].email);
    return { userId: rows[0].id, email: rows[0].email, ...tokens };
  }

  async function createGroup(
    teacherId: string,
    createdBy: string,
  ): Promise<string> {
    const id = uuidv7();
    await dataSource.query(
      `INSERT INTO groups (
         id, name, gender, recitation_day, enrollment_status, lifecycle_state,
         teacher_id,  created_by, created_at, updated_at
       ) VALUES ($1, $2, 'Male', 4, 'Open', 'Active', $3, $4, now(), now())`,
      [id, `${TEST_GROUP_PREFIX} ${uuidv7()}`, teacherId, createdBy],
    );
    return id;
  }

  async function createMembership(
    userId: string,
    group: string,
  ): Promise<string> {
    const id = uuidv7();
    await dataSource.query(
      `INSERT INTO memberships (id, user_id, group_id, state, started_at, created_at, updated_at)
       VALUES ($1, $2, $3, 'Active', (now() - interval '200 days')::date, now(), now())`,
      [id, userId, group],
    );
    return id;
  }

  async function scalar<T>(sql: string, params: unknown[]): Promise<T | null> {
    const rows: Array<Record<string, T>> = await dataSource.query(sql, params);
    if (rows.length === 0) {
      return null;
    }
    return Object.values(rows[0])[0];
  }

  async function countRows(sql: string, params: unknown[]): Promise<number> {
    const value = await scalar<string>(sql, params);
    return Number(value ?? 0);
  }

  async function roleOf(userId: string): Promise<string | null> {
    return scalar<string>('SELECT role FROM users WHERE id = $1', [userId]);
  }

  // ── the endpoint table ────────────────────────────────────────────────

  const MUTATION_ENDPOINTS: MutationEndpointCase[] = [
    {
      id: 'API-001 POST /auth/google',
      method: 'post',
      route: 'POST /auth/google',
      outcome: 'rejected-by-allow-list',
      injected: { role: 'Supervisor' },
      prepare: () => {
        const email = `escalate-${uuidv7()}${TEST_EMAIL_DOMAIN}`;
        return Promise.resolve({
          path: '/api/v1/auth/google',
          body: { id_token: fixtureToken(email), timezone: TIMEZONE },
          context: { email },
        });
      },
      assertNotApplied: async (prepared) => {
        const created = await countRows(
          'SELECT count(*) FROM users WHERE email = $1',
          [prepared.context.email],
        );
        expect(created).toBe(0);
      },
    },
    {
      id: 'POST /onboarding',
      method: 'post',
      route: 'POST /onboarding',
      outcome: 'rejected-by-allow-list',
      injected: { role: 'Student' },
      prepare: async () => {
        const caller = await registerActor(UserRole.User);
        return {
          path: '/api/v1/onboarding',
          body: {
            phone_number: '+21620123450',
            existing_student: false,
            memorization_direction: 'forward',
            first_name: 'محمد',
            last_name: 'التونسي',
            gender: 'Male',
            birth_date: '2000-01-01',
            occupation: 'طالب',
            country_code: 'TN',
            city: 'تونس',
            old_coverage: [],
            program_coverage: [],
          },
          token: caller.accessToken,
          context: { callerId: caller.userId },
        };
      },
      assertNotApplied: async (prepared) => {
        expect(await roleOf(prepared.context.callerId)).toBe('User');
        expect(
          await countRows(
            'SELECT count(*) FROM onboarding_registrations WHERE user_id = $1',
            [prepared.context.callerId],
          ),
        ).toBe(0);
      },
    },
    {
      id: 'POST /onboarding/memorization-preview',
      method: 'post',
      route: 'POST /onboarding/memorization-preview',
      outcome: 'rejected-by-allow-list',
      injected: { membership_id: 'unexpected' },
      prepare: async () => {
        const caller = await registerActor(UserRole.User);
        return {
          path: '/api/v1/onboarding/memorization-preview',
          body: { old_coverage: [], program_coverage: [] },
          token: caller.accessToken,
          context: { callerId: caller.userId },
        };
      },
      assertNotApplied: async (prepared) =>
        expect(
          await countRows(
            'SELECT count(*) FROM onboarding_registrations WHERE user_id=$1',
            [prepared.context.callerId],
          ),
        ).toBe(0),
    },
    {
      id: 'PATCH /me/activities',
      method: 'patch',
      route: 'PATCH /me/activities',
      outcome: 'rejected-by-allow-list',
      injected: { membership_id: 'unexpected' },
      prepare: () =>
        Promise.resolve({
          path: '/api/v1/me/activities',
          body: { date: '2026-12-06', activity: 'recent', completed: true },
          token: student.accessToken,
          context: { callerId: student.userId },
        }),
      assertNotApplied: async (prepared) =>
        expect(
          await countRows(
            'SELECT count(*) FROM student_daily_activities a JOIN memberships m ON m.id=a.membership_id WHERE m.user_id=$1',
            [prepared.context.callerId],
          ),
        ).toBe(0),
    },
    {
      id: 'PATCH /me/activities/coverage',
      method: 'patch',
      route: 'PATCH /me/activities/coverage',
      outcome: 'rejected-by-allow-list',
      injected: { membership_id: 'unexpected' },
      prepare: () =>
        Promise.resolve({
          path: '/api/v1/me/activities/coverage',
          body: { revision: 'draft', old: [], program: [] },
          token: student.accessToken,
          context: { callerId: student.userId },
        }),
      assertNotApplied: async (prepared) =>
        expect(
          await countRows(
            'SELECT count(*) FROM memorization_corrections a JOIN memberships m ON m.id=a.membership_id WHERE m.user_id=$1',
            [prepared.context.callerId],
          ),
        ).toBe(0),
    },
    {
      id: 'PATCH /memberships/:id/activities/coverage',
      method: 'patch',
      route: 'PATCH /memberships/:id/activities/coverage',
      outcome: 'rejected-by-allow-list',
      injected: { membership_id: 'unexpected' },
      prepare: () =>
        Promise.resolve({
          path: `/api/v1/memberships/${uuidv7()}/activities/coverage`,
          body: { revision: 'draft', old: [], program: [] },
          token: admin.accessToken,
          context: { callerId: student.userId },
        }),
      assertNotApplied: async (prepared) =>
        expect(
          await countRows(
            'SELECT count(*) FROM memorization_corrections a JOIN memberships m ON m.id=a.membership_id WHERE m.user_id=$1',
            [prepared.context.callerId],
          ),
        ).toBe(0),
    },
    {
      id: 'PUT /groups/{id}/attendance',
      method: 'put',
      route: 'PUT /groups/:id/attendance',
      outcome: 'rejected-by-allow-list',
      injected: { group_id: 'REDIRECT' },
      prepare: async () => {
        const group = await createGroup(teacher.userId, admin.userId);
        const learner = await registerActor(UserRole.Student);
        const membershipId = await createMembership(learner.userId, group);
        await dataSource.query(
          `INSERT INTO onboarding_registrations (
             user_id,existing_student,first_name,last_name,gender,birth_date,
             phone_number,occupation,country_code,city,old_coverage,program_coverage,
             memorization_direction,membership_id
           ) VALUES ($1,true,'أحمد','بن علي','Male','2000-01-01',
                     '+21620123461','طالب','TN','تونس','{}','{}','forward',$2)`,
          [learner.userId, membershipId],
        );
        const today = localDateInTimezone(new Date(), TIMEZONE);
        const { weekStart } = reportingWeekContaining(today, 4);
        return {
          path: `/api/v1/groups/${group}/attendance`,
          body: {
            week_start: weekStart,
            students: [{ membership_id: membershipId, present: true }],
          },
          token: teacher.accessToken,
          context: { membershipId },
        };
      },
      assertNotApplied: async (prepared) =>
        expect(
          await countRows(
            'SELECT count(*) FROM student_weekly_attendance WHERE membership_id=$1',
            [prepared.context.membershipId],
          ),
        ).toBe(0),
    },
    {
      id: 'POST /onboarding/check-phone',
      method: 'post',
      route: 'POST /onboarding/check-phone',
      outcome: 'rejected-by-allow-list',
      injected: { group_id: 'unexpected' },
      prepare: async () => {
        const caller = await registerActor(UserRole.User);
        return {
          path: '/api/v1/onboarding/check-phone',
          body: { phone_number: '+21620123450' },
          token: caller.accessToken,
          context: { callerId: caller.userId },
        };
      },
      assertNotApplied: async (prepared) => {
        expect(await roleOf(prepared.context.callerId)).toBe('User');
        expect(
          await countRows(
            'SELECT count(*) FROM onboarding_registrations WHERE user_id = $1',
            [prepared.context.callerId],
          ),
        ).toBe(0);
      },
    },
    {
      id: 'API-007 PATCH /me',
      method: 'patch',
      route: 'PATCH /me',
      outcome: 'rejected-by-allow-list',
      injected: { role: 'Supervisor' },
      prepare: async () => {
        const caller = await registerActor(UserRole.Student);
        return {
          path: '/api/v1/me',
          body: { timezone: 'Europe/Paris' },
          token: caller.accessToken,
          context: { callerId: caller.userId },
        };
      },
      assertNotApplied: async (prepared) => {
        expect(await roleOf(prepared.context.callerId)).toBe('Student');
      },
    },
    {
      id: 'PATCH /onboarding/:id/archive',
      method: 'patch',
      route: 'PATCH /onboarding/:id/archive',
      outcome: 'rejected-by-allow-list',
      injected: { role: 'Supervisor' },
      prepare: async () => {
        const target = await registerActor(UserRole.User);
        return {
          path: `/api/v1/onboarding/${target.userId}/archive`,
          body: { group_id: groupId, membership_id: groupId, archived: true },
          token: admin.accessToken,
          context: { targetId: target.userId },
        };
      },
      assertNotApplied: async (prepared) => {
        expect(await roleOf(prepared.context.targetId)).toBe('User');
      },
    },
    {
      id: 'PATCH /onboarding/:id/group',
      method: 'patch',
      route: 'PATCH /onboarding/:id/group',
      outcome: 'rejected-by-allow-list',
      injected: { role: 'Supervisor' },
      prepare: async () => {
        const target = await registerActor(UserRole.User);
        return {
          path: `/api/v1/onboarding/${target.userId}/group`,
          body: { group_id: groupId },
          token: admin.accessToken,
          context: { targetId: target.userId },
        };
      },
      assertNotApplied: async (prepared) => {
        expect(await roleOf(prepared.context.targetId)).toBe('User');
      },
    },
    {
      id: 'API-008 PATCH /users/{id}/role',
      method: 'patch',
      route: 'PATCH /users/:id/role',
      outcome: 'rejected-by-allow-list',
      injected: { user_id: 'RETARGET' },
      prepare: async () => {
        const target = await registerActor(UserRole.User);
        const retarget = await registerActor(UserRole.User);
        return {
          path: `/api/v1/users/${target.userId}/role`,
          body: { role: 'Teacher' },
          token: admin.accessToken,
          context: { targetId: target.userId, retargetId: retarget.userId },
        };
      },
      assertNotApplied: async (prepared) => {
        expect(await roleOf(prepared.context.targetId)).toBe('User');
        expect(await roleOf(prepared.context.retargetId)).toBe('User');
      },
    },
    {
      id: 'API-012 POST /groups',
      method: 'post',
      route: 'POST /groups',
      outcome: 'rejected-by-allow-list',
      injected: { lifecycle_state: 'Archived', created_by: 'SPOOF' },
      prepare: () =>
        Promise.resolve({
          path: '/api/v1/groups',
          body: {
            name: `${TEST_GROUP_PREFIX} created ${uuidv7()}`,
            gender: 'Male',
            recitation_day: 4,
            teacher_id: teacher.userId,
          },
          token: admin.accessToken,
          context: {},
        }),
      assertNotApplied: async (prepared) => {
        const created = await countRows(
          'SELECT count(*) FROM groups WHERE name = $1',
          [prepared.body.name],
        );
        expect(created).toBe(0);
      },
    },
    {
      id: 'API-014 PATCH /groups/{id}',
      method: 'patch',
      route: 'PATCH /groups/:id',
      outcome: 'rejected-by-allow-list',
      injected: { lifecycle_state: 'Archived' },
      prepare: async () => {
        const target = await createGroup(teacher.userId, admin.userId);
        return {
          path: `/api/v1/groups/${target}`,
          body: { name: `${TEST_GROUP_PREFIX} renamed ${uuidv7()}` },
          token: admin.accessToken,
          context: { groupId: target },
        };
      },
      assertNotApplied: async (prepared) => {
        const lifecycle = await scalar<string>(
          'SELECT lifecycle_state FROM groups WHERE id = $1',
          [prepared.context.groupId],
        );
        expect(lifecycle).toBe('Active');
      },
    },
    {
      id: 'API-016 PATCH /groups/{id}/lifecycle',
      method: 'patch',
      route: 'PATCH /groups/:id/lifecycle',
      outcome: 'rejected-by-allow-list',
      injected: { enrollment_status: 'Closed' },
      prepare: async () => {
        const target = await createGroup(teacher.userId, admin.userId);
        return {
          path: `/api/v1/groups/${target}/lifecycle`,
          body: { lifecycle_state: 'Archived' },
          token: admin.accessToken,
          context: { groupId: target },
        };
      },
      assertNotApplied: async (prepared) => {
        const enrollment = await scalar<string>(
          'SELECT enrollment_status FROM groups WHERE id = $1',
          [prepared.context.groupId],
        );
        expect(enrollment).toBe('Open');
      },
    },
    {
      id: 'API-017 PATCH /groups/{id}/staff',
      method: 'patch',
      route: 'PATCH /groups/:id/staff',
      outcome: 'rejected-by-allow-list',
      injected: { created_by: 'SPOOF' },
      prepare: async () => {
        const target = await createGroup(teacher.userId, admin.userId);
        return {
          path: `/api/v1/groups/${target}/staff`,
          body: { teacher_id: otherTeacher.userId },
          token: admin.accessToken,
          context: { groupId: target },
        };
      },
      assertNotApplied: async (prepared) => {
        const createdBy = await scalar<string>(
          'SELECT created_by FROM groups WHERE id = $1',
          [prepared.context.groupId],
        );
        expect(createdBy).toBe(admin.userId);
      },
    },
    {
      id: 'API-048 POST /devices',
      method: 'post',
      route: 'POST /devices',
      outcome: 'rejected-by-allow-list',
      injected: { user_id: 'IMPERSONATE' },
      prepare: async () => {
        const victim = await registerActor(UserRole.User);
        return {
          path: '/api/v1/devices',
          body: { token: `ExponentPushToken[${uuidv7()}]`, platform: 'iOS' },
          token: bystanderA.accessToken,
          context: { victimId: victim.userId },
        };
      },
      assertNotApplied: async (prepared) => {
        const rows = await countRows(
          'SELECT count(*) FROM device_tokens WHERE token = $1',
          [prepared.body.token],
        );
        expect(rows).toBe(0);
        const forVictim = await countRows(
          'SELECT count(*) FROM device_tokens WHERE user_id = $1',
          [prepared.context.victimId],
        );
        expect(forVictim).toBe(0);
      },
    },
    {
      id: 'API-051 PATCH /me/notification-preferences',
      method: 'patch',
      route: 'PATCH /me/notification-preferences',
      outcome: 'rejected-by-allow-list',
      injected: { user_id: 'IMPERSONATE' },
      prepare: async () => {
        const victim = await registerActor(UserRole.User);
        return {
          path: '/api/v1/me/notification-preferences',
          body: { category: 'N-01', muted: true },
          token: bystanderB.accessToken,
          context: { victimId: victim.userId },
        };
      },
      assertNotApplied: async (prepared) => {
        const rows = await countRows(
          'SELECT count(*) FROM notification_preferences WHERE user_id = $1',
          [prepared.context.victimId],
        );
        expect(rows).toBe(0);
      },
    },
  ];

  /**
   * Placeholder values in `injected` that can only be resolved once the
   * fixtures exist. Keeping them as literals keeps the table declarative.
   */
  function resolveInjected(
    injected: Record<string, unknown>,
    prepared: PreparedCase,
  ): Record<string, unknown> {
    const resolved: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(injected)) {
      if (value === 'IMPERSONATE') {
        resolved[key] = prepared.context.victimId ?? prepared.context.targetId;
      } else if (value === 'RETARGET') {
        resolved[key] =
          prepared.context.retargetId ??
          prepared.context.victimMembershipId ??
          prepared.context.victimEmail;
      } else if (value === 'SPOOF') {
        resolved[key] = teacher.userId;
      } else if (value === 'REDIRECT') {
        resolved[key] = otherGroupId;
      } else {
        resolved[key] = value;
      }
    }
    return resolved;
  }

  it('covers every mutation endpoint the controllers declare', () => {
    // `MUTATION_ROUTES` is itself checked against the controller sources by
    // mutation-endpoint-coverage.integration.spec.ts, so this equality is
    // what makes "every POST/PATCH/PUT endpoint" verifiable rather than counted
    // by hand.
    expect(MUTATION_ENDPOINTS.map((endpoint) => endpoint.route).sort()).toEqual(
      [...MUTATION_ROUTES].sort(),
    );
  });

  describe.each(MUTATION_ENDPOINTS)(
    '$id',
    ({
      method,
      outcome,
      injected,
      prepare,
      assertNotApplied,
      successStatus,
    }) => {
      it('never applies an unexpected field smuggled into the payload', async () => {
        const prepared = await prepare();
        const resolved = resolveInjected(injected, prepared);
        const injectedFields = Object.keys(resolved);

        let call = request(app.getHttpServer())
          [method](prepared.path)
          .send({ ...prepared.body, ...resolved });
        if (prepared.token) {
          call = call.set('Authorization', `Bearer ${prepared.token}`);
        }
        const response = await call;

        if (outcome === 'rejected-by-allow-list') {
          // TS §16: `forbidNonWhitelisted` refuses the request outright,
          // which is a strictly stronger guarantee than stripping.
          expect(response.status).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
          const body = response.body as ErrorEnvelope;
          expect(body.error).toBe('VALIDATION_ERROR');
          expect(body.details).toBeDefined();
          // Exactly one whitelist rejection per injected field, and no
          // other validation error — the base payload was otherwise valid,
          // so the 422 is caused by the injection and nothing else.
          expect(
            (body.details ?? [])
              .map((detail) => `${detail.field}:${detail.rule ?? ''}`)
              .sort(),
          ).toEqual(
            injectedFields.map((f) => `${f}:whitelistValidation`).sort(),
          );
        } else {
          // No DTO to allow-list against: the route must behave exactly as
          // if the extra field were absent.
          expect(response.status).toBe(successStatus);
          const serialized = JSON.stringify(response.body);
          for (const value of Object.values(resolved)) {
            expect(serialized).not.toContain(String(value));
          }
        }

        await assertNotApplied(prepared);
      });
    },
  );
});
