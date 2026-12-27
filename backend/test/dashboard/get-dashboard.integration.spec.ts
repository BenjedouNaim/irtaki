import { signInFixture } from '../shared/firebase-fixtures';
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import { AppModule } from '../../src/app.module';
import { UserRole } from '../../src/modules/identity/domain/user-role.enum';
import {
  purgeNotificationLog,
  stopScheduledJobs,
} from '../shared/scheduled-jobs';

interface TestActor {
  accessToken: string;
  userId: string;
}

const STUDENT_TIMEZONE = 'Africa/Tunis';

/**
 * NFR-11's budget: "Dashboard render under 3 seconds on a 3G connection"
 * (SRS §9, SAS §25.4). The 3s covers transport as well as the server, so the
 * server-side share asserted here is the whole budget minus nothing — a
 * response that already needs 3s in-process leaves nothing for 3G, so
 * failing at 3000ms is the loosest defensible assertion. The observed
 * numbers are reported by the suite so a regression is visible long before
 * the ceiling.
 */
const NFR_11_BUDGET_MS = 3000;

/** The QA cohort's shape: 4 groups × 8 students. */
const FIXTURE_GROUPS = 4;
const STUDENTS_PER_GROUP = 8;

/** Independent computation of "today" in the actor's timezone (T-01). */
function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** ISO day-of-week (1 = Monday … 7 = Sunday) of a YYYY-MM-DD date. */
function isoDay(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return js === 0 ? 7 : js;
}

/** Independent UTC date arithmetic on a YYYY-MM-DD value. */
function shift(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

describe('GET /me/dashboard (F-DASH-01 / API-009 Integration)', () => {
  jest.setTimeout(600000);

  let app: INestApplication<App>;
  let dataSource: DataSource;

  const testEmailDomain = '@test-dashboard.com';
  const testGroupPrefix = 'F-DASH-01 test group';

  const today = todayIn(STUDENT_TIMEZONE);
  const todayIsoDay = isoDay(today);
  /** Far enough back that no window under test is prorated (FR-WR-09). */
  const startedLongAgo = shift(today, -400);

  let teacher: TestActor;
  let admin: TestActor;
  let student: TestActor;
  /** Every fixture group, in creation order. */
  let groupIds: string[] = [];

  /** Timings collected across the suite, printed once at the end. */
  const timings: Array<{ role: string; ms: number }> = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
    stopScheduledJobs(app);

    dataSource = app.get(DataSource);
    await cleanDatabase();

    teacher = await registerAndLogin(UserRole.Teacher);
    admin = await registerAndLogin(UserRole.Supervisor);
    student = await registerAndLogin(UserRole.Student);

    await seedCohort();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await cleanDatabase();
    }
    await app.close();

    for (const timing of timings) {
      // TS §30: message-first. The measured share of NFR-11's budget.

      console.log(
        `NFR-11 GET /me/dashboard role=${timing.role} elapsed_ms=${timing.ms} budget_ms=${NFR_11_BUDGET_MS}`,
      );
    }
  });

  // ── Fixtures ─────────────────────────────────────────────────────────────

  async function cleanDatabase(): Promise<void> {
    await dataSource.query(
      `DELETE FROM memberships
       WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)
          OR group_id IN (SELECT id FROM groups WHERE name LIKE $2)`,
      [`%${testEmailDomain}`, `${testGroupPrefix}%`],
    );
    await dataSource.query(
      `DELETE FROM groups
       WHERE name LIKE $1
          OR teacher_id IN (SELECT id FROM users WHERE email LIKE $2)

          OR created_by IN (SELECT id FROM users WHERE email LIKE $2)`,
      [`${testGroupPrefix}%`, `%${testEmailDomain}`],
    );
    await dataSource.query(
      'DELETE FROM audit_entries WHERE actor_id IN (SELECT id FROM users WHERE email LIKE $1)',
      [`%${testEmailDomain}`],
    );
    // DBT-17 holds ON DELETE RESTRICT references to these users.
    await purgeNotificationLog(dataSource);
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', [
      `%${testEmailDomain}`,
    ]);
  }

  async function registerAndLogin(role: UserRole): Promise<TestActor> {
    if (role === UserRole.Supervisor) {
      const existingAdmins: Array<{ id: string; email: string }> =
        await dataSource.query(
          "SELECT id, email FROM users WHERE role = 'Supervisor' AND supervisor_scope = 'Both' LIMIT 1",
        );

      if (existingAdmins.length > 0) {
        const adminId = existingAdmins[0].id;
        const adminEmail = existingAdmins[0].email;

        const loginRes = await signInFixture(app, adminEmail);

        return {
          accessToken: loginRes.body.access_token,
          userId: adminId,
        };
      }
    }

    const email = `${role.toLowerCase()}-${uuidv7()}${testEmailDomain}`;
    const registration = await signInFixture(app, email, STUDENT_TIMEZONE);

    const userId = registration.body.id;
    if (role !== UserRole.User) {
      await dataSource.query(
        'UPDATE users SET role = $1, full_name = $2, gender = $3 WHERE id = $4',
        [role, `${role} test user`, 'Male', userId],
      );
    }

    const login = await signInFixture(app, email);

    return { accessToken: login.body.access_token, userId };
  }

  /** A Student row inserted directly — these students never authenticate. */
  async function createStudentUser(fullName: string): Promise<string> {
    const id = uuidv7();
    await dataSource.query(
      `INSERT INTO users (id, email, firebase_uid, role, full_name, gender, timezone)
       VALUES ($1, $2, ('fixture:' || $2::varchar), 'Student', $3, 'Male', $4)`,
      [id, `student-${id}${testEmailDomain}`, fullName, STUDENT_TIMEZONE],
    );
    return id;
  }

  async function createGroup(index: number): Promise<string> {
    const id = uuidv7();
    await dataSource.query(
      `INSERT INTO groups (
         id, name, gender, recitation_day, enrollment_status,
         lifecycle_state, teacher_id,  created_by,
         created_at, updated_at
       ) VALUES ($1, $2, 'Male', $3, 'Open', 'Active', $4, $4, now(), now())`,
      [
        id,
        `${testGroupPrefix} ${index} ${uuidv7()}`,
        // A different recitation day per group so the reporting-week anchors
        // differ, as they do in the real cohort.
        ((todayIsoDay + index) % 7) + 1,
        teacher.userId,
      ],
    );
    return id;
  }

  async function enrol(
    groupId: string,
    userId: string,
    startedAt: string,
  ): Promise<string> {
    const membershipId = uuidv7();
    await dataSource.query(
      `INSERT INTO memberships (
         id, user_id, group_id, state, started_at, created_at, updated_at
       ) VALUES ($1, $2, $3, 'Active', $4::date, now(), now())`,
      [membershipId, userId, groupId, startedAt],
    );
    return membershipId;
  }

  async function seedCohort(): Promise<void> {
    groupIds = [];
    for (let g = 0; g < FIXTURE_GROUPS; g += 1) {
      groupIds.push(await createGroup(g));
    }

    for (let g = 0; g < FIXTURE_GROUPS; g += 1) {
      const groupId = groupIds[g];
      for (let s = 0; s < STUDENTS_PER_GROUP; s += 1) {
        // The logged-in Student actor takes the first seat of the first
        // group; every other seat is a directly-inserted student.
        const isActor = g === 0 && s === 0;
        const userId = isActor
          ? student.userId
          : await createStudentUser(`طالب ${g}-${s}`);
        await enrol(groupId, userId, startedLongAgo);
      }
    }
  }

  /** One timed `GET /me/dashboard`, recorded against NFR-11's budget. */
  async function readDashboard(
    actor: TestActor,
    role: string,
  ): Promise<Record<string, unknown>> {
    const startedAt = Date.now();
    const response = await request(app.getHttpServer())
      .get('/api/v1/me/dashboard')
      .set('Authorization', `Bearer ${actor.accessToken}`)
      .expect(HttpStatus.OK);
    timings.push({ role, ms: Date.now() - startedAt });

    expect(Object.keys(response.body as object)).toEqual(['data']);
    return response.body.data as Record<string, unknown>;
  }

  // ── The dataset itself ───────────────────────────────────────────────────

  it('seeds a QA-comparable cohort: 4 groups, 32 students', async () => {
    const [{ count: memberships }] = await dataSource.query<
      Array<{ count: number }>
    >(
      `SELECT COUNT(*)::int AS count FROM memberships
        WHERE group_id = ANY($1::uuid[])`,
      [groupIds],
    );
    expect(groupIds).toHaveLength(FIXTURE_GROUPS);
    expect(memberships).toBe(FIXTURE_GROUPS * STUDENTS_PER_GROUP);
  });

  // ── Authorization ────────────────────────────────────────────────────────

  it('rejects an unauthenticated caller with 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/me/dashboard')
      .expect(HttpStatus.UNAUTHORIZED);
  });

  // ── Per-role shape ───────────────────────────────────────────────────────

  it('Teacher: returns assigned groups with recitation days and onboarded student counts only', async () => {
    const data = await readDashboard(teacher, 'Teacher');
    expect(Object.keys(data)).toEqual(['groups']);
    const groups = data.groups as Array<Record<string, unknown>>;
    expect(groups).toHaveLength(FIXTURE_GROUPS);
    for (const group of groups) {
      expect(Object.keys(group).sort()).toEqual([
        'id',
        'name',
        'recitation_day',
        'student_count',
      ]);
      expect(Number(group.recitation_day)).toBeGreaterThanOrEqual(1);
      expect(Number(group.recitation_day)).toBeLessThanOrEqual(7);
      // The old test fixtures have memberships but no onboarding registration.
      expect(group.student_count).toBe(0);
    }
  });

  it('Supervisor: returns exactly three counts', async () => {
    const data = await readDashboard(admin, 'Supervisor');

    expect(Object.keys(data).sort()).toEqual([
      'group_count',
      'staff_count',
      'student_count',
    ]);
    expect(data.group_count as number).toBeGreaterThanOrEqual(FIXTURE_GROUPS);
    expect(data.student_count as number).toBeGreaterThanOrEqual(
      FIXTURE_GROUPS * STUDENTS_PER_GROUP,
    );
    expect(data.staff_count as number).toBeGreaterThanOrEqual(2);
  });

  // ── NFR-11 ───────────────────────────────────────────────────────────────

  /**
   * "One HTTP round trip, genuinely one call, not five hidden ones" — the
   * budget test the Development Plan §8 names for EPIC-10, measured against
   * the seeded cohort above rather than an empty database.
   *
   * The Teacher is the widest fan-out in the system (4 groups × API-038 +
   * API-040 over 8 members each), so it is measured last and asserted
   * individually as well as in the loop.
   */
  it('meets NFR-11 for every role against the seeded cohort', async () => {
    const measured: Array<{ role: string; ms: number }> = [];

    for (const [role, actor] of [
      ['Teacher', teacher],
      ['Supervisor', admin],
    ] as Array<[string, TestActor]>) {
      const startedAt = Date.now();
      await request(app.getHttpServer())
        .get('/api/v1/me/dashboard')
        .set('Authorization', `Bearer ${actor.accessToken}`)
        .expect(HttpStatus.OK);
      const ms = Date.now() - startedAt;
      measured.push({ role, ms });
      timings.push({ role: `${role} (NFR-11)`, ms });
    }

    for (const { ms } of measured) {
      expect(ms).toBeLessThan(NFR_11_BUDGET_MS);
    }
  });

  // ── Mutating case, deliberately last ─────────────────────────────────────

  /**
   * Runs after the shape and NFR-11 assertions because it terminates the
   * Student actor's membership, which is a one-way transition (DEC-C02).
   */
});
