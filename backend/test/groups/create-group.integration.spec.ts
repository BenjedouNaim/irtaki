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

describe('POST /groups (API-013 Integration)', () => {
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
      "DELETE FROM memberships WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test-create-group.com') OR group_id IN (SELECT id FROM groups WHERE teacher_id IN (SELECT id FROM users WHERE email LIKE '%@test-create-group.com') OR created_by IN (SELECT id FROM users WHERE email LIKE '%@test-create-group.com'))",
    );
    await dataSource.query(
      "DELETE FROM groups WHERE teacher_id IN (SELECT id FROM users WHERE email LIKE '%@test-create-group.com') OR created_by IN (SELECT id FROM users WHERE email LIKE '%@test-create-group.com') OR name LIKE '%حلقة فحص إنشاء%'",
    );
    await dataSource.query(
      "DELETE FROM audit_entries WHERE actor_id IN (SELECT id FROM users WHERE email LIKE '%@test-create-group.com')",
    );
    await dataSource.query(
      "DELETE FROM users WHERE email LIKE '%@test-create-group.com'",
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

  // 1. Valid create -> 201, shape match, audit_entries check
  describe('Valid create by Supervisor', () => {
    it('creates group with 201, lifecycle_state=Active', async () => {
      const admin = await registerAndLogin(
        'admin-create@test-create-group.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-1@test-create-group.com',
        UserRole.Teacher,
        'الشيخ محمود الحصري',
        'Male',
      );

      const payload = {
        name: 'حلقة فحص إنشاء - قالون 1',
        gender: 'Male',
        recitation_day: 3,
        teacher_id: teacher.userId,
      };

      const res = await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send(payload)
        .expect(HttpStatus.CREATED);

      const body = res.body as { data: GroupListItemDto };
      expect(body.data).toBeDefined();
      expect(body.data.id).toBeDefined();
      expect(body.data.name).toBe(payload.name);
      expect(body.data.gender).toBe('Male');
      expect(body.data.recitation_day).toBe(3);
      expect(body.data.lifecycle_state).toBe('Active');
      expect(body.data.teacher).toEqual({
        id: teacher.userId,
        full_name: 'الشيخ محمود الحصري',
      });
    });
  });

  it('creates an active group with just a teacher', async () => {
    const admin = await registerAndLogin(
      'admin-create@test-create-group.com',
      UserRole.Supervisor,
    );
    const teacher = await registerAndLogin(
      'teacher-only@test-create-group.com',
      UserRole.Teacher,
      'معلّم',
      'Male',
    );
    const res = await request(app.getHttpServer())
      .post('/api/v1/groups')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'حلقة فحص إنشاء - دون مساعد',
        gender: 'Male',
        recitation_day: 3,
        teacher_id: teacher.userId,
      })
      .expect(HttpStatus.CREATED);
    expect(res.body).toMatchObject({
      data: {
        lifecycle_state: 'Active',
        teacher: { id: teacher.userId },
      },
    });
    expect(res.body).not.toHaveProperty('data.enrollment_status');
  });

  // 2 & 3. VR-24: Unqualified staff
  describe('VR-24 Staff Validation', () => {
    it('returns 422 with VR-24 detail when teacher is not a Teacher role', async () => {
      const admin = await registerAndLogin(
        'admin-create@test-create-group.com',
        UserRole.Supervisor,
      );
      const studentAsTeacher = await registerAndLogin(
        'student-as-teacher@test-create-group.com',
        UserRole.Student,
        'طالب عادي',
        'Male',
      );

      const res = await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          name: 'حلقة فحص إنشاء - خطأ معلم',
          gender: 'Male',
          recitation_day: 1,
          teacher_id: studentAsTeacher.userId,
        })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);

      const body = res.body as {
        statusCode: number;
        details: Array<{ field: string; rule: string }>;
      };
      expect(body.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'teacher_id', rule: 'VR-24' }),
        ]),
      );
    });
  });

  // 4 & 5. DTO Validation
  describe('DTO Validation', () => {
    it('returns 422 on invalid gender', async () => {
      const admin = await registerAndLogin(
        'admin-create@test-create-group.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-4@test-create-group.com',
        UserRole.Teacher,
      );

      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          name: 'حلقة فحص إنشاء - جنس خاطئ',
          gender: 'Other',
          recitation_day: 1,
          teacher_id: teacher.userId,
        })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);
    });

    it('returns 422 on invalid recitation_day (0 and 8)', async () => {
      const admin = await registerAndLogin(
        'admin-create@test-create-group.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-5@test-create-group.com',
        UserRole.Teacher,
      );

      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          name: 'حلقة فحص إنشاء - يوم 0',
          gender: 'Male',
          recitation_day: 0,
          teacher_id: teacher.userId,
        })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);

      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          name: 'حلقة فحص إنشاء - يوم 8',
          gender: 'Female',
          recitation_day: 8,
          teacher_id: teacher.userId,
        })
        .expect(HttpStatus.UNPROCESSABLE_ENTITY);
    });
  });

  // 6. Duplicate Name -> 409
  describe('Duplicate group name', () => {
    it('returns 409 GROUP_NAME_TAKEN when group with same name already exists', async () => {
      const admin = await registerAndLogin(
        'admin-create@test-create-group.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-6@test-create-group.com',
        UserRole.Teacher,
        'الشيخ سعيد',
        'Male',
      );

      const duplicateName = 'حلقة فحص إنشاء - اسم مكرر';

      // Create first group
      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          name: duplicateName,
          gender: 'Male',
          recitation_day: 4,
          teacher_id: teacher.userId,
        })
        .expect(HttpStatus.CREATED);

      // Attempt to create second group with same name
      const res = await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          name: duplicateName,
          gender: 'Female',
          recitation_day: 6,
          teacher_id: teacher.userId,
        })
        .expect(HttpStatus.CONFLICT);

      const body = res.body as { statusCode: number; error: string };
      expect(body.statusCode).toBe(HttpStatus.CONFLICT);
      expect(body.error).toBe('GROUP_NAME_TAKEN');
    });
  });

  // 7. Concurrency race test
  describe('Concurrency Race', () => {
    it('handles near-simultaneous POST requests with identical names: exactly one 201, one 409, 1 DB row', async () => {
      const admin = await registerAndLogin(
        'admin-create@test-create-group.com',
        UserRole.Supervisor,
      );
      const teacher = await registerAndLogin(
        'teacher-7@test-create-group.com',
        UserRole.Teacher,
        'الشيخ أنيس',
        'Male',
      );

      const concurrentName = 'حلقة فحص إنشاء - سباق متزامن';

      const payload1 = {
        name: concurrentName,
        gender: 'Male',
        recitation_day: 1,
        teacher_id: teacher.userId,
      };

      const payload2 = {
        name: concurrentName,
        gender: 'Female',
        recitation_day: 2,
        teacher_id: teacher.userId,
      };

      const [res1, res2] = await Promise.all([
        request(app.getHttpServer())
          .post('/api/v1/groups')
          .set('Authorization', `Bearer ${admin.accessToken}`)
          .send(payload1),
        request(app.getHttpServer())
          .post('/api/v1/groups')
          .set('Authorization', `Bearer ${admin.accessToken}`)
          .send(payload2),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([HttpStatus.CREATED, HttpStatus.CONFLICT]);

      const conflictRes =
        res1.status === Number(HttpStatus.CONFLICT) ? res1 : res2;

      expect((conflictRes.body as { error: string }).error).toBe(
        'GROUP_NAME_TAKEN',
      );

      // Verify only 1 row exists in DB
      const dbRows: Array<{ id: string; name: string }> =
        await dataSource.query('SELECT id, name FROM groups WHERE name = $1', [
          concurrentName,
        ]);
      expect(dbRows.length).toBe(1);
    });
  });

  // 8. Authorization negative tests
  describe('Authorization', () => {
    it('returns 401 Unauthorized when unauthenticated', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .send({
          name: 'حلقة غير مصرح',
          gender: 'Male',
          recitation_day: 1,
          teacher_id: uuidv7(),
        })
        .expect(HttpStatus.UNAUTHORIZED);
    });

    it('returns 403 Forbidden for Teacher', async () => {
      const teacher = await registerAndLogin(
        'teacher-auth@test-create-group.com',
        UserRole.Teacher,
      );

      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${teacher.accessToken}`)
        .send({
          name: 'حلقة محظورة',
          gender: 'Male',
          recitation_day: 1,
          teacher_id: teacher.userId,
        })
        .expect(HttpStatus.FORBIDDEN);
    });

    it('returns 403 Forbidden for Student', async () => {
      const student = await registerAndLogin(
        'student-auth@test-create-group.com',
        UserRole.Student,
      );

      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${student.accessToken}`)
        .send({
          name: 'حلقة محظورة',
          gender: 'Male',
          recitation_day: 1,
          teacher_id: student.userId,
        })
        .expect(HttpStatus.FORBIDDEN);
    });

    it('returns 403 Forbidden for User', async () => {
      const user = await registerAndLogin(
        'user-auth@test-create-group.com',
        UserRole.User,
      );

      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', `Bearer ${user.accessToken}`)
        .send({
          name: 'حلقة محظورة',
          gender: 'Male',
          recitation_day: 1,
          teacher_id: user.userId,
        })
        .expect(HttpStatus.FORBIDDEN);
    });
  });
});
