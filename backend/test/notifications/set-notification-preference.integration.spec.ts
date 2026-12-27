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

interface PreferenceRow {
  id: string;
  user_id: string;
  category: string;
  muted: boolean;
}

/** SAS §22.2 — the three account-critical events (BR-61, `is_mutable=false`). */
const ACCOUNT_CRITICAL = ['N-08'];
/** SAS §22.2 — the five mutable events. */
const MUTABLE = ['N-01', 'N-02', 'N-05', 'N-06', 'N-07'];

describe('PATCH /me/notification-preferences (F-NOT-04 / API-051 Integration)', () => {
  jest.setTimeout(60000);

  let app: INestApplication<App>;
  let dataSource: DataSource;

  const testEmailDomain = '@test-set-notification-preference.com';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();

    // ADR-024's crons are live inside a booted AppModule; every suite
    // drives the jobs it cares about with its own clock instead.
    stopScheduledJobs(app);

    dataSource = app.get(DataSource);
    await cleanDatabase();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await cleanDatabase();
    }
    await app.close();
  });

  async function cleanDatabase(): Promise<void> {
    await purgeNotificationLog(dataSource);
    await dataSource.query(
      'DELETE FROM notification_preferences WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)',
      [`%${testEmailDomain}`],
    );
    await dataSource.query(
      'DELETE FROM audit_entries WHERE actor_id IN (SELECT id FROM users WHERE email LIKE $1)',
      [`%${testEmailDomain}`],
    );
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', [
      `%${testEmailDomain}`,
    ]);
  }

  async function registerAndLogin(role: UserRole): Promise<TestActor> {
    // Reuse the single Supervisor row via the password-reset trick (house pattern,
    // DB-UQ-08: exactly one Supervisor system-wide).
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
    const registration = await signInFixture(app, email, 'Africa/Tunis');

    const userId = registration.body.id;
    await dataSource.query(
      'UPDATE users SET role = $1, full_name = $2, gender = $3 WHERE id = $4',
      [role, `${role} test user`, 'Male', userId],
    );

    const login = await signInFixture(app, email);

    return { accessToken: login.body.access_token, userId };
  }

  function patch(actor: TestActor, body: Record<string, unknown>) {
    return request(app.getHttpServer())
      .patch('/api/v1/me/notification-preferences')
      .set('Authorization', `Bearer ${actor.accessToken}`)
      .send(body);
  }

  async function rowsFor(userId: string): Promise<PreferenceRow[]> {
    return dataSource.query<PreferenceRow[]>(
      'SELECT * FROM notification_preferences WHERE user_id = $1 ORDER BY category',
      [userId],
    );
  }

  it.each(MUTABLE)('rejects unavailable category %s', async (category) => {
    const actor = await registerAndLogin(UserRole.Student);
    await patch(actor, { category, muted: true }).expect(422);
  });
  describe('an account-critical category (VR-38 / BR-61)', () => {
    it.each(ACCOUNT_CRITICAL)(
      'answers 422 ACCOUNT_CRITICAL_CATEGORY when muting %s',
      async (category) => {
        const student = await registerAndLogin(UserRole.Student);

        const res = await patch(student, { category, muted: true }).expect(
          HttpStatus.UNPROCESSABLE_ENTITY,
        );

        expect(res.body.statusCode).toBe(422);
        expect(res.body.error).toBe('ACCOUNT_CRITICAL_CATEGORY');
        expect(res.body.message).toBe('هذه الفئة حساسة للحساب ولا يمكن كتمها');
        expect(res.body.correlationId).toEqual(expect.any(String));
        expect(await rowsFor(student.userId)).toHaveLength(0);
      },
    );

    // "enforced server-side regardless of what the client sends" (#113):
    // the answer is decided on `notification_categories.is_mutable`, so a
    // client cannot smuggle mutability in through the body either.
    it('ignores a client-supplied is_mutable and still refuses', async () => {
      const student = await registerAndLogin(UserRole.Student);

      const res = await patch(student, {
        category: 'N-08',
        muted: true,
        is_mutable: true,
      }).expect(HttpStatus.UNPROCESSABLE_ENTITY);

      expect(res.body.statusCode).toBe(422);
      expect(await rowsFor(student.userId)).toHaveLength(0);
    });

    it('refuses an unmute of the same category — it is not writable at all', async () => {
      const student = await registerAndLogin(UserRole.Student);

      const res = await patch(student, {
        category: 'N-08',
        muted: false,
      }).expect(HttpStatus.UNPROCESSABLE_ENTITY);

      expect(res.body.error).toBe('ACCOUNT_CRITICAL_CATEGORY');
      expect(await rowsFor(student.userId)).toHaveLength(0);
    });

    it('never exposes the DB-CHK-09 trigger text (APIS §9.5)', async () => {
      const student = await registerAndLogin(UserRole.Student);

      const res = await patch(student, {
        category: 'N-08',
        muted: true,
      }).expect(HttpStatus.UNPROCESSABLE_ENTITY);

      const serialised = JSON.stringify(res.body);
      expect(serialised).not.toContain('account-critical and cannot be muted');
      expect(serialised).not.toContain('notification_categories');
      expect(res.body.stack).toBeUndefined();
    });

    it.each([
      UserRole.User,
      UserRole.Student,
      UserRole.Teacher,
      UserRole.Supervisor,
    ])(
      'refuses a %s too — no role may mute an account-critical category',
      async (role) => {
        const actor = await registerAndLogin(role);

        await patch(actor, { category: 'N-08', muted: true }).expect(
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      },
    );
  });

  describe('validation and authentication', () => {
    it('answers 422 VALIDATION_ERROR for a category outside the catalogue', async () => {
      const student = await registerAndLogin(UserRole.Student);

      const res = await patch(student, {
        category: 'N-99',
        muted: true,
      }).expect(HttpStatus.UNPROCESSABLE_ENTITY);

      expect(res.body.error).toBe('VALIDATION_ERROR');
      expect(res.body.details).toEqual([
        {
          field: 'category',
          rule: 'DBT-15',
          message: 'فئة الإشعارات "N-99" غير معروفة',
        },
      ]);
      expect(await rowsFor(student.userId)).toHaveLength(0);
    });

    it.each([
      { category: 'N-01' },
      { muted: true },
      { category: '', muted: true },
      { category: 'N-01', muted: 'true' },
    ])('answers 422 for the malformed body %p', async (body) => {
      const student = await registerAndLogin(UserRole.Student);

      const res = await patch(student, body as Record<string, unknown>).expect(
        HttpStatus.UNPROCESSABLE_ENTITY,
      );

      expect(res.body.error).toBe('VALIDATION_ERROR');
      expect(res.body.details.length).toBeGreaterThan(0);
    });

    it('rejects an unauthenticated call with 401 (AuthGuard runs first)', async () => {
      const res = await request(app.getHttpServer())
        .patch('/api/v1/me/notification-preferences')
        .send({ category: 'N-01', muted: true })
        .expect(HttpStatus.UNAUTHORIZED);

      expect(res.body.statusCode).toBe(401);
    });
  });
});
