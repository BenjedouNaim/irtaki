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

describe('PATCH /groups/:id/staff (API-016 Integration)', () => {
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
      "DELETE FROM memberships WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test-reassign-staff.com') OR group_id IN (SELECT id FROM groups WHERE teacher_id IN (SELECT id FROM users WHERE email LIKE '%@test-reassign-staff.com') OR created_by IN (SELECT id FROM users WHERE email LIKE '%@test-reassign-staff.com'))",
    );
    await dataSource.query(
      "DELETE FROM groups WHERE teacher_id IN (SELECT id FROM users WHERE email LIKE '%@test-reassign-staff.com') OR created_by IN (SELECT id FROM users WHERE email LIKE '%@test-reassign-staff.com') OR name LIKE '%حلقة فحص إعادة تعيين الكادر%'",
    );
    await dataSource.query(
      "DELETE FROM audit_entries WHERE actor_id IN (SELECT id FROM users WHERE email LIKE '%@test-reassign-staff.com')",
    );
    await dataSource.query(
      "DELETE FROM users WHERE email LIKE '%@test-reassign-staff.com'",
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

  // 1. Valid reassignment (Supervisor)
  describe('Valid staff reassignment by Supervisor', () => {
    it('successfully swaps only teacher (partial swap)', async () => {
      const admin = await registerAndLogin(
        'admin-staff-2@test-reassign-staff.com',
        UserRole.Supervisor,
      );
      const initialTeacher = await registerAndLogin(
        'teacher-init-2@test-reassign-staff.com',
        UserRole.Teacher,
        'الشيخ الأولي 2',
      );
      const newTeacher = await registerAndLogin(
        'teacher-new-2@test-reassign-staff.com',
        UserRole.Teacher,
        'الشيخ الجديد 2',
      );

      const group = await createTestGroup(
        admin.accessToken,
        'حلقة فحص إعادة تعيين الكادر - معلم فقط',
        initialTeacher.userId,
      );

      const res = await request(app.getHttpServer())
        .patch(`/api/v1/groups/${group.id}/staff`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          teacher_id: newTeacher.userId,
        })
        .expect(HttpStatus.OK);

      const body = res.body as { data: GroupListItemDto };
      expect(body.data.teacher.id).toBe(newTeacher.userId);
    });
  });

  // 2. Role mismatch VR-24 -> 422
  describe('Role mismatch (VR-24 Validation)', () => {
    it('returns 422 when provided teacher lacks Teacher role', async () => {
      const admin = await registerAndLogin(
        'admin-staff-vr@test-reassign-staff.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-vr@test-reassign-staff.com',
        UserRole.Teacher,
      );

      const studentUser = await registerAndLogin(
        'student-vr@test-reassign-staff.com',
        UserRole.Student,
      );

      const group = await createTestGroup(
        admin.accessToken,
        'حلقة فحص إعادة تعيين الكادر - خطأ أدوار',
        teacher.userId,
      );

      const res = await request(app.getHttpServer())
        .patch(`/api/v1/groups/${group.id}/staff`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          teacher_id: studentUser.userId,
        })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);

      const body = res.body as {
        statusCode: number;
        error: string;
        details: Array<{ field: string; rule: string }>;
      };
      expect(body.statusCode).toBe(422);
      expect(body.error).toBe('VALIDATION_ERROR');
      expect(body.details).toHaveLength(1);
      expect(body.details.map((d) => d.field)).toEqual(['teacher_id']);
    });
  });

  // 3. Same-user no-op -> 200
  describe('Same-user no-op', () => {
    it('returns 200 without modifying DB or creating audit row when reassigning to same users', async () => {
      const admin = await registerAndLogin(
        'admin-staff-noop@test-reassign-staff.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-noop@test-reassign-staff.com',
        UserRole.Teacher,
        'الشيخ الحالي',
      );

      const group = await createTestGroup(
        admin.accessToken,
        'حلقة فحص إعادة تعيين الكادر - بدون تغيير',
        teacher.userId,
      );

      const res = await request(app.getHttpServer())
        .patch(`/api/v1/groups/${group.id}/staff`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          teacher_id: teacher.userId,
        })
        .expect(HttpStatus.OK);

      const body = res.body as { data: GroupListItemDto };
      expect(body.data.id).toBe(group.id);
      expect(body.data.teacher.id).toBe(teacher.userId);

      // Verify no audit row was created
      const auditRows: Array<{ id: string }> = await dataSource.query(
        "SELECT id FROM audit_entries WHERE actor_id = $1 AND action = 'STAFF_REASSIGNED' AND target_id = $2",
        [admin.userId, group.id],
      );
      expect(auditRows.length).toBe(0);
    });
  });

  // 4. Not-found group -> 404
  describe('Not Found', () => {
    it('returns 404 when group does not exist', async () => {
      const admin = await registerAndLogin(
        'admin-staff-nf@test-reassign-staff.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-nf-staff@test-reassign-staff.com',
        UserRole.Teacher,
      );

      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/staff`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          teacher_id: teacher.userId,
        })
        .expect(HttpStatus.NOT_FOUND);
    });
  });

  // 5. Role-based authorization tests (parameterized per TS.md)
  describe('Role-based authorization', () => {
    it('returns 401 Unauthorized when unauthenticated', async () => {
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/staff`)
        .send({ teacher_id: uuidv7() })
        .expect(HttpStatus.UNAUTHORIZED);
    });

    it('returns 403 Forbidden for Teacher', async () => {
      const teacher = await registerAndLogin(
        'teacher-auth-staff@test-reassign-staff.com',
        UserRole.Teacher,
      );
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/staff`)
        .set('Authorization', `Bearer ${teacher.accessToken}`)
        .send({ teacher_id: teacher.userId })
        .expect(HttpStatus.FORBIDDEN);
    });

    it('returns 403 Forbidden for Student', async () => {
      const student = await registerAndLogin(
        'student-auth-staff@test-reassign-staff.com',
        UserRole.Student,
      );
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/staff`)
        .set('Authorization', `Bearer ${student.accessToken}`)
        .send({ teacher_id: uuidv7() })
        .expect(HttpStatus.FORBIDDEN);
    });

    it('returns 403 Forbidden for User', async () => {
      const user = await registerAndLogin(
        'user-auth-staff@test-reassign-staff.com',
        UserRole.User,
      );
      const randomId = uuidv7();

      await request(app.getHttpServer())
        .patch(`/api/v1/groups/${randomId}/staff`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .send({ teacher_id: uuidv7() })
        .expect(HttpStatus.FORBIDDEN);
    });
  });
});
