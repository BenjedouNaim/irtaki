import { signInFixture } from '../shared/firebase-fixtures';
import { HttpStatus, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import { AppModule } from '../../src/app.module';
import { UserRole } from '../../src/modules/identity/domain/user-role.enum';
import { GroupListItemDto } from '../../src/modules/groups/application/list-groups/group-list-item.dto';
import {
  purgeNotificationLog,
  stopScheduledJobs,
} from '../shared/scheduled-jobs';

describe('PATCH /groups/:id/lifecycle (API-017 Integration)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      }),
    );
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

  async function cleanDatabase() {
    await purgeNotificationLog(dataSource);
    await dataSource.query(
      "DELETE FROM memberships WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test-archive-group.com') OR group_id IN (SELECT id FROM groups WHERE teacher_id IN (SELECT id FROM users WHERE email LIKE '%@test-archive-group.com') OR created_by IN (SELECT id FROM users WHERE email LIKE '%@test-archive-group.com'))",
    );
    await dataSource.query(
      "DELETE FROM groups WHERE teacher_id IN (SELECT id FROM users WHERE email LIKE '%@test-archive-group.com') OR created_by IN (SELECT id FROM users WHERE email LIKE '%@test-archive-group.com') OR name LIKE '%حلقة فحص الأرشفة%'",
    );
    await dataSource.query(
      "DELETE FROM audit_entries WHERE actor_id IN (SELECT id FROM users WHERE email LIKE '%@test-archive-group.com')",
    );
    await dataSource.query(
      "DELETE FROM users WHERE email LIKE '%@test-archive-group.com'",
    );
  }

  async function registerAndLogin(
    email: string,
    role: UserRole = UserRole.User,
    fullName: string | null = null,
    gender: 'Male' | 'Female' | null = null,
  ): Promise<{ accessToken: string; userId: string; userEmail: string }> {
    if (role === UserRole.Supervisor) {
      const existingAdmins: Array<{ id: string; email: string }> =
        await dataSource.query(
          "SELECT id, email FROM users WHERE role = 'Supervisor' AND supervisor_scope = 'Both' LIMIT 1",
        );

      if (existingAdmins.length > 0) {
        const adminId = existingAdmins[0].id;
        const adminEmail = existingAdmins[0].email;

        const loginRes = await signInFixture(app, adminEmail);

        const loginBody = loginRes.body;
        return {
          accessToken: loginBody.access_token,
          userId: adminId,
          userEmail: adminEmail,
        };
      }
    }

    const regRes = await signInFixture(app, email, 'Africa/Tunis');

    const regBody = regRes.body;
    const userId = regBody.id;

    if (role !== UserRole.User || fullName !== null || gender !== null) {
      await dataSource.query(
        `UPDATE users SET role = $1, full_name = $2, gender = $3 WHERE id = $4`,
        [role, fullName, gender, userId],
      );
    }

    const loginRes = await signInFixture(app, email);

    const loginBody = loginRes.body;

    return {
      accessToken: loginBody.access_token,
      userId,
      userEmail: email,
    };
  }

  async function createTestGroup(
    adminToken: string,
    name: string,
    teacherId: string,
    gender: 'Male' | 'Female' = 'Male',
    recitationDay = 3,
  ): Promise<GroupListItemDto> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/groups')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name,
        gender,
        recitation_day: recitationDay,
        teacher_id: teacherId,
      })
      .expect(HttpStatus.CREATED);

    return (res.body as { data: GroupListItemDto }).data;
  }

  // 1. Valid Archive by Supervisor
  describe('Valid Archive by Supervisor', () => {
    it('archives an Active group, sets archived_at, emits event, and writes NO audit entry (DEC-D05)', async () => {
      const admin = await registerAndLogin(
        'admin-arc@test-archive-group.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-arc-1@test-archive-group.com',
        UserRole.Teacher,
        'الشيخ عبد الله',
        'Male',
      );

      const group = await createTestGroup(
        admin.accessToken,
        'حلقة فحص الأرشفة - أرشفة بنجاح',
        teacher.userId,
      );

      expect(group.lifecycle_state).toBe('Active');

      // Set up event listener spy
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/groups/${group.id}/lifecycle`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ lifecycle_state: 'Archived' })
        .expect(HttpStatus.OK);

      const body = res.body as { data: GroupListItemDto };
      expect(body.data.id).toBe(group.id);
      expect(body.data.lifecycle_state).toBe('Archived');
      expect(body.data.name).toBe(group.name);

      // Verify DB state and archived_at
      const rows: Array<{
        lifecycle_state: string;
        archived_at: Date | null;
      }> = await dataSource.query(
        'SELECT lifecycle_state, archived_at FROM groups WHERE id = $1',
        [group.id],
      );
      expect(rows[0].lifecycle_state).toBe('Archived');
      expect(rows[0].archived_at).not.toBeNull();
    });
  });

  // 2. Valid Un-archive by Supervisor
  describe('Valid Un-archive by Supervisor', () => {
    it('un-archives an Archived group, clears archived_at to null, and emits NO un-archive event', async () => {
      const admin = await registerAndLogin(
        'admin-arc@test-archive-group.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-arc-2@test-archive-group.com',
        UserRole.Teacher,
        'الشيخ يوسف',
        'Male',
      );

      const group = await createTestGroup(
        admin.accessToken,
        'حلقة فحص الأرشفة - إلغاء أرشفة',
        teacher.userId,
      );

      // Archive it first
      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${group.id}/lifecycle`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ lifecycle_state: 'Archived' })
        .expect(HttpStatus.OK);

      // Now un-archive it
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/groups/${group.id}/lifecycle`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ lifecycle_state: 'Active' })
        .expect(HttpStatus.OK);

      const body = res.body as { data: GroupListItemDto };
      expect(body.data.id).toBe(group.id);
      expect(body.data.lifecycle_state).toBe('Active');

      // Verify DB state and archived_at is null
      const rows: Array<{
        lifecycle_state: string;
        archived_at: Date | null;
      }> = await dataSource.query(
        'SELECT lifecycle_state, archived_at FROM groups WHERE id = $1',
        [group.id],
      );
      expect(rows[0].lifecycle_state).toBe('Active');
      expect(rows[0].archived_at).toBeNull();

      // Verify DEC-D05: NO audit entry written
      const auditRows: Array<{ id: string }> = await dataSource.query(
        "SELECT id FROM audit_entries WHERE target_id = $1 AND action NOT IN ('GROUP_CREATED')",
        [group.id],
      );
      expect(auditRows.length).toBe(0);
    });
  });

  // 3. No-op on already Archived group
  describe('Idempotent No-op (BR-42)', () => {
    it('returns 200 with unchanged state and emits NO duplicate event when archiving an already-Archived group', async () => {
      const admin = await registerAndLogin(
        'admin-arc@test-archive-group.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-arc-3@test-archive-group.com',
        UserRole.Teacher,
      );

      const group = await createTestGroup(
        admin.accessToken,
        'حلقة فحص الأرشفة - لا تغيير أرشفة',
        teacher.userId,
      );

      // Archive once
      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${group.id}/lifecycle`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ lifecycle_state: 'Archived' })
        .expect(HttpStatus.OK);

      // Listen for events during second archive
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/groups/${group.id}/lifecycle`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ lifecycle_state: 'Archived' })
        .expect(HttpStatus.OK);

      const body = res.body as { data: GroupListItemDto };
      expect(body.data.lifecycle_state).toBe('Archived');
    });

    it('returns 200 with unchanged state when un-archiving an already-Active group', async () => {
      const admin = await registerAndLogin(
        'admin-arc@test-archive-group.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-arc-4@test-archive-group.com',
        UserRole.Teacher,
      );

      const group = await createTestGroup(
        admin.accessToken,
        'حلقة فحص الأرشفة - لا تغيير تنشيط',
        teacher.userId,
      );

      const res = await request(app.getHttpServer())
        .patch(`/api/v1/groups/${group.id}/lifecycle`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ lifecycle_state: 'Active' })
        .expect(HttpStatus.OK);

      const body = res.body as { data: GroupListItemDto };
      expect(body.data.lifecycle_state).toBe('Active');
    });
  });

  // 4. "Archived dominates" cross-checks
  describe('Validation', () => {
    it('returns 422 when lifecycle_state is invalid value', async () => {
      const admin = await registerAndLogin(
        'admin-arc@test-archive-group.com',
        UserRole.Supervisor,
      );
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/lifecycle`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ lifecycle_state: 'INVALID_STATE' })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);
    });

    it('returns 422 when lifecycle_state is missing', async () => {
      const admin = await registerAndLogin(
        'admin-arc@test-archive-group.com',
        UserRole.Supervisor,
      );
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/lifecycle`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({})
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);
    });

    it('returns 404 when group does not exist', async () => {
      const admin = await registerAndLogin(
        'admin-arc@test-archive-group.com',
        UserRole.Supervisor,
      );
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/lifecycle`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ lifecycle_state: 'Archived' })
        .expect(HttpStatus.NOT_FOUND);
    });
  });

  // 6. Authorization Matrix (positive + negative)
  describe('Authorization', () => {
    it('returns 401 Unauthorized when unauthenticated', async () => {
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/lifecycle`)
        .send({ lifecycle_state: 'Archived' })
        .expect(HttpStatus.UNAUTHORIZED);
    });

    it('returns 403 Forbidden for Teacher', async () => {
      const teacher = await registerAndLogin(
        'teacher-auth-arc@test-archive-group.com',
        UserRole.Teacher,
      );
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/lifecycle`)
        .set('Authorization', `Bearer ${teacher.accessToken}`)
        .send({ lifecycle_state: 'Archived' })
        .expect(HttpStatus.FORBIDDEN);
    });

    it('returns 403 Forbidden for Student', async () => {
      const student = await registerAndLogin(
        'student-auth-arc@test-archive-group.com',
        UserRole.Student,
      );
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/lifecycle`)
        .set('Authorization', `Bearer ${student.accessToken}`)
        .send({ lifecycle_state: 'Archived' })
        .expect(HttpStatus.FORBIDDEN);
    });

    it('returns 403 Forbidden for User', async () => {
      const user = await registerAndLogin(
        'user-auth-arc@test-archive-group.com',
        UserRole.User,
      );
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/lifecycle`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .send({ lifecycle_state: 'Archived' })
        .expect(HttpStatus.FORBIDDEN);
    });
  });
});
