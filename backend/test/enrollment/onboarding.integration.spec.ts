import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import { AppModule } from '../../src/app.module';
import type { TeacherMonitoringUseCase } from '../../src/modules/progress/application/teacher-monitoring.use-case';
import type { TeacherDashboardDto } from '../../src/modules/dashboard/application/get-dashboard/dashboard-response.dto';
import type { StudentActivitiesUseCase } from '../../src/modules/progress/application/student-activities.use-case';
import { signInFixture } from '../shared/firebase-fixtures';
import { stopScheduledJobs } from '../shared/scheduled-jobs';

type Activities = Awaited<ReturnType<StudentActivitiesUseCase['execute']>>;

const base = {
  existing_student: true,
  memorization_direction: 'forward',
  first_name: 'محمد',
  last_name: 'التونسي',
  gender: 'Male',
  birth_date: '2000-01-01',
  occupation: 'طالب',
  country_code: 'TN',
  city: 'تونس',
  old_coverage: [{ from: { surah: 1, ayah: 1 }, to: { surah: 1, ayah: 7 } }],
  program_coverage: [
    { from: { surah: 2, ayah: 1 }, to: { surah: 2, ayah: 13 } },
    { from: { surah: 2, ayah: 14 }, to: { surah: 2, ayah: 23 } },
  ],
};

describe('Onboarding — roster claim and registration', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  const groupId = uuidv7();
  const domain = '@onboarding-test.example';
  const http = () => request(app.getHttpServer());
  const signIn = async () =>
    (await signInFixture(app, `${uuidv7()}${domain}`)).body;
  const post = (token: string, data: Record<string, unknown>) =>
    http()
      .post('/api/v1/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send(data);
  beforeAll(async () => {
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
    stopScheduledJobs(app);
    db = app.get(DataSource);
    const recitationDay = ((new Date().getUTCDay() + 2) % 7) + 1;
    await db.query(
      `INSERT INTO groups (id,name,gender,recitation_day,enrollment_status,lifecycle_state,teacher_id,assistant_id,created_by)
      SELECT $1,$2,'Male',$3,'Closed','Active', t.id,a.id,d.id FROM users t, users a, users d
      WHERE t.email='teacher1@irtaki.tn' AND a.email='assistant1@irtaki.tn' AND d.role='Admin'`,
      [groupId, `Onboarding ${groupId}`, recitationDay],
    );
  });
  afterAll(async () => {
    if (db?.isInitialized) {
      await db.query('DELETE FROM student_roster_links WHERE group_id=$1', [
        groupId,
      ]);
      await db.query(
        'DELETE FROM onboarding_registrations WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)',
        [`%${domain}`],
      );
      await db.query(
        'DELETE FROM coverage_intervals WHERE coverage_id IN (SELECT id FROM memorization_coverage WHERE membership_id IN (SELECT id FROM memberships WHERE group_id=$1))',
        [groupId],
      );
      await db.query(
        'DELETE FROM memorization_coverage WHERE membership_id IN (SELECT id FROM memberships WHERE group_id=$1)',
        [groupId],
      );
      await db.query(
        'DELETE FROM student_daily_activities WHERE membership_id IN (SELECT id FROM memberships WHERE group_id=$1)',
        [groupId],
      );
      await db.query('DELETE FROM memberships WHERE group_id=$1', [groupId]);
      await db.query('DELETE FROM groups WHERE id=$1', [groupId]);
      await db.query(
        'DELETE FROM audit_entries WHERE actor_id IN (SELECT id FROM users WHERE email LIKE $1)',
        [`%${domain}`],
      );
      await db.query('DELETE FROM users WHERE email LIKE $1', [`%${domain}`]);
    }
    await app?.close();
  });
  const link = (phone: string) =>
    db.query(
      'INSERT INTO student_roster_links (phone_number,group_id) VALUES ($1,$2)',
      [phone, groupId],
    );
  it('previews both directions, records editable activities and rejects past dates or other roles', async () => {
    const phone = '+21620123459';
    await link(phone);
    const user = await signIn();
    const auth = `Bearer ${user.access_token}`;
    const payload = {
      old_coverage: base.old_coverage,
      program_coverage: base.program_coverage,
    };
    await http()
      .post('/api/v1/onboarding/memorization-preview')
      .set('Authorization', auth)
      .send(payload)
      .expect(200)
      .expect((r) =>
        expect(r.body).toMatchObject({
          forward: { from: { surah: 2, ayah: 24 } },
        }),
      );
    await http()
      .get('/api/v1/me/activities')
      .set('Authorization', auth)
      .expect(403);
    await post(user.access_token, { ...base, phone_number: phone }).expect(200);
    const response = await http()
      .get('/api/v1/me/activities')
      .set('Authorization', auth)
      .expect(200);
    const { date, memorization } = response.body as Activities;
    if (!memorization) throw new Error('Expected memorization portion');
    expect(memorization.from).toEqual({ surah: 2, ayah: 24 });
    const mark = {
      date,
      activity: 'memorization',
      completed: true,
      end_ayah: memorization.from.ayah,
    };
    await http()
      .patch('/api/v1/me/activities')
      .set('Authorization', auth)
      .send({ ...mark, date: '2000-01-01' })
      .expect(422);
    await http()
      .patch('/api/v1/me/activities')
      .set('Authorization', auth)
      .send({ ...mark, end_ayah: 999 })
      .expect(422);
    await http()
      .patch('/api/v1/me/activities')
      .set('Authorization', auth)
      .send(mark)
      .expect(200)
      .expect((r) =>
        expect((r.body as Activities).memorization?.completed).toBe(true),
      );
    await http()
      .patch('/api/v1/me/activities')
      .set('Authorization', auth)
      .send({ date, activity: 'recent', completed: true })
      .expect(200)
      .expect((r) =>
        expect((r.body as Activities).recent.completed).toBe(true),
      );
    await http()
      .patch('/api/v1/me/activities')
      .set('Authorization', auth)
      .send({ ...mark, completed: false })
      .expect(200)
      .expect((r) =>
        expect((r.body as Activities).memorization?.completed).toBe(false),
      );
    await http()
      .get('/api/v1/me/activities')
      .set('Authorization', auth)
      .expect(200)
      .expect((r) => {
        expect((r.body as Activities).memorization?.completed).toBe(false);
        expect((r.body as Activities).recent.completed).toBe(true);
      });
  });
  it('records both revision portions independently and does not count new students as missing reports', async () => {
    const phone = '+21620123460';
    await link(phone);
    const student = await signIn();
    await post(student.access_token, {
      ...base,
      phone_number: phone,
      program_coverage: [
        { from: { surah: 2, ayah: 1 }, to: { surah: 3, ayah: 90 } },
      ],
    }).expect(200);
    const token = `Bearer ${student.access_token}`;
    const planResponse = await http()
      .get('/api/v1/me/activities')
      .set('Authorization', token)
      .expect(200);
    const plan = planResponse.body as Activities;
    expect(plan.cycle.length).toBe(2);
    expect(plan.rotating.ranges.length).toBeGreaterThan(0);
    await http()
      .patch('/api/v1/me/activities')
      .set('Authorization', token)
      .send({ date: plan.date, activity: 'rotating', completed: true })
      .expect(200)
      .expect((r) => {
        expect((r.body as Activities).rotating.completed).toBe(true);
        expect((r.body as Activities).recent.completed).toBe(false);
      });
    await http()
      .patch('/api/v1/me/activities')
      .set('Authorization', token)
      .send({ date: plan.date, activity: 'recent', completed: true })
      .expect(200)
      .expect((r) => {
        expect((r.body as Activities).rotating.completed).toBe(true);
        expect((r.body as Activities).recent.completed).toBe(true);
      });
    const [member] = await db.query<Array<{ id: string }>>(
      'SELECT id FROM memberships WHERE user_id=$1',
      [student.id],
    );
    const staff = await db.query<Array<{ email: string }>>(
      "SELECT email FROM users WHERE email IN ('teacher1@irtaki.tn','assistant1@irtaki.tn') OR role='Admin'",
    );
    for (const person of staff) {
      const { body } = await signInFixture(app, person.email);
      await http()
        .get('/api/v1/me/activities')
        .set('Authorization', `Bearer ${body.access_token}`)
        .expect(403);
      await http()
        .patch('/api/v1/me/activities')
        .set('Authorization', `Bearer ${body.access_token}`)
        .send({ date: plan.date, activity: 'recent', completed: true })
        .expect(403);
      await http()
        .post('/api/v1/onboarding/memorization-preview')
        .set('Authorization', `Bearer ${body.access_token}`)
        .send({ old_coverage: [], program_coverage: [] })
        .expect(403);
      if (person.email !== 'teacher1@irtaki.tn') {
        for (const path of [
          `/api/v1/groups/${groupId}/activities`,
          `/api/v1/memberships/${member.id}/activities`,
        ])
          await http()
            .get(path)
            .set('Authorization', `Bearer ${body.access_token}`)
            .expect(403);
      }
      if (person.email === 'teacher1@irtaki.tn')
        await http()
          .get(`/api/v1/memberships/${member.id}/performance`)
          .set('Authorization', `Bearer ${body.access_token}`)
          .expect(200)
          .expect((r) => {
            expect(r.body).toMatchObject({
              data: { commitment_score: null, day_breakdown: { no_report: 0 } },
            });
          });
    }
    const { body: teacher } = await signInFixture(app, 'teacher1@irtaki.tn');
    await link('+21620123461'); // unclaimed roster numbers must not count.
    const teacherAuth = `Bearer ${teacher.access_token}`;
    await http()
      .get(`/api/v1/groups/${groupId}/activities`)
      .set('Authorization', teacherAuth)
      .expect(200)
      .expect((r) => {
        const result = r.body as Awaited<
          ReturnType<TeacherMonitoringUseCase['group']>
        >;
        expect(result.group.id).toBe(groupId);
        expect(
          result.students.find((student) => student.membership_id === member.id)
            ?.counts,
        ).toEqual({
          memorization: { completed: 0, expected: 1 },
          recent: { completed: 1, expected: 1 },
          rotating: { completed: 1, expected: 1 },
        });
      });
    await http()
      .get(`/api/v1/memberships/${member.id}/activities`)
      .set('Authorization', teacherAuth)
      .expect(200)
      .expect((r) => {
        const result = r.body as Awaited<
          ReturnType<TeacherMonitoringUseCase['student']>
        >;
        expect(result).toMatchObject({
          membership_id: member.id,
          week_offset: 0,
          has_previous: false,
        });
        expect(
          result.days.find((d) => d.date === plan.date)?.activity,
        ).toMatchObject({
          recent: { ...plan.recent, completed: true },
          rotating: { ...plan.rotating, completed: true },
        });
      });
    await http()
      .get('/api/v1/me/dashboard')
      .set('Authorization', teacherAuth)
      .expect(200)
      .expect((r) => {
        const result = r.body as { data: TeacherDashboardDto };
        expect(
          result.data.groups.find((g) => g.id === groupId)?.student_count,
        ).toBe(2);
      });
    await http()
      .get(`/api/v1/memberships/${member.id}/activities?week_offset=1`)
      .set('Authorization', teacherAuth)
      .expect(422);
    await http()
      .get(`/api/v1/groups/${uuidv7()}/activities`)
      .set('Authorization', teacherAuth)
      .expect(403);
    await http()
      .get(`/api/v1/memberships/${uuidv7()}/activities`)
      .set('Authorization', teacherAuth)
      .expect(403);
    await http()
      .get(`/api/v1/groups/${groupId}/activities`)
      .set('Authorization', token)
      .expect(403);
    await http()
      .get(`/api/v1/memberships/${member.id}/activities`)
      .set('Authorization', token)
      .expect(403);
    const { body: otherTeacher } = await signInFixture(
      app,
      'teacher2@irtaki.tn',
    );
    const otherAuth = `Bearer ${otherTeacher.access_token}`;
    await http()
      .get(`/api/v1/groups/${groupId}/activities`)
      .set('Authorization', otherAuth)
      .expect(403);
    await http()
      .get(`/api/v1/memberships/${member.id}/activities`)
      .set('Authorization', otherAuth)
      .expect(403);
    await http().get(`/api/v1/groups/${groupId}/activities`).expect(401);
    await http().get(`/api/v1/memberships/${member.id}/activities`).expect(401);
    await http().get('/api/v1/me/activities').expect(401);
    expect(
      await db.query('SELECT id FROM daily_reports WHERE membership_id=$1', [
        member.id,
      ]),
    ).toHaveLength(0);
    expect(
      await db.query('SELECT id FROM weekly_reports WHERE membership_id=$1', [
        member.id,
      ]),
    ).toHaveLength(0);
  });
  it('creates a membership, canonical program coverage and permanent claim atomically; permits a closed existing group', async () => {
    const phone = '+21620123451';
    await link(phone);
    const user = await signIn();
    await http()
      .get('/api/v1/onboarding')
      .set('Authorization', `Bearer ${user.access_token}`)
      .expect(200, { completed: false });
    await http()
      .post('/api/v1/onboarding/check-phone')
      .set('Authorization', `Bearer ${user.access_token}`)
      .send({ phone_number: phone })
      .expect(200, { valid: true });
    expect(
      (
        await db.query<{ claimed_by: string | null }[]>(
          'SELECT claimed_by FROM student_roster_links WHERE phone_number=$1',
          [phone],
        )
      )[0].claimed_by,
    ).toBeNull();
    await post(user.access_token, { ...base, phone_number: phone }).expect(
      200,
      { role: 'Student' },
    );
    await http()
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${user.access_token}`)
      .expect(200)
      .expect((r) =>
        expect(r.body).toMatchObject({
          role: 'Student',
          full_name: 'محمد التونسي',
          gender: 'Male',
        }),
      );
    const rows = await db.query<Record<string, unknown>[]>(
      `SELECT o.old_coverage::text old_coverage,o.program_coverage::text program_coverage,m.group_id,m.join_request_id,c.ahzab_completed,c.last_memorized_ordinal,i.start_ordinal,i.end_ordinal,l.claimed_by
      FROM onboarding_registrations o JOIN memberships m ON m.id=o.membership_id JOIN memorization_coverage c ON c.membership_id=m.id JOIN coverage_intervals i ON i.coverage_id=c.id JOIN student_roster_links l ON l.phone_number=o.phone_number WHERE o.user_id=$1`,
      [user.id],
    );
    expect(rows).toEqual([
      {
        old_coverage: '{[1,8)}',
        program_coverage: '{[8,31)}',
        group_id: groupId,
        join_request_id: null,
        ahzab_completed: 0,
        last_memorized_ordinal: null,
        start_ordinal: 8,
        end_ordinal: 30,
        claimed_by: user.id,
      },
    ]);
    // The persisted coverage invariant also applies to later program updates.
    await expect(
      db.query(
        `INSERT INTO coverage_intervals (id,coverage_id,start_ordinal,end_ordinal)
         SELECT $2,c.id,1,7 FROM memorization_coverage c
         JOIN onboarding_registrations o ON o.membership_id=c.membership_id
         WHERE o.user_id=$1`,
        [user.id, uuidv7()],
      ),
    ).rejects.toMatchObject({ code: '23514' });
    const rival = await signIn();
    await http()
      .post('/api/v1/onboarding/check-phone')
      .set('Authorization', `Bearer ${rival.access_token}`)
      .send({ phone_number: phone })
      .expect(409)
      .expect((r) =>
        expect((r.body as { error: string }).error).toBe(
          'PHONE_ALREADY_CLAIMED',
        ),
      );
    await post(rival.access_token, { ...base, phone_number: phone }).expect(
      409,
    );
    await http()
      .get('/api/v1/onboarding')
      .set('Authorization', `Bearer ${user.access_token}`)
      .expect(403);
  });
  it('records a new registration even when the number matches an existing roster entry', async () => {
    const phone = '+21620123452';
    await link(phone);
    const user = await signIn();
    await post(user.access_token, {
      ...base,
      phone_number: phone,
      existing_student: false,
      program_coverage: [],
    }).expect(200, { role: 'User' });
    await http()
      .get('/api/v1/onboarding')
      .set('Authorization', `Bearer ${user.access_token}`)
      .expect(200, { completed: true });
    expect(
      (
        await db.query<{ claimed_by: string | null }[]>(
          'SELECT claimed_by FROM student_roster_links WHERE phone_number=$1',
          [phone],
        )
      )[0].claimed_by,
    ).toBeNull();
    expect(
      (
        await db.query<{ membership_id: string | null }[]>(
          'SELECT membership_id FROM onboarding_registrations WHERE user_id=$1',
          [user.id],
        )
      )[0].membership_id,
    ).toBeNull();
    await post(user.access_token, {
      ...base,
      phone_number: phone,
      existing_student: false,
      program_coverage: [],
    }).expect(409);
  });
  it('records unmatched existing students, including empty coverage and international phones', async () => {
    const user = await signIn();
    await post(user.access_token, {
      ...base,
      phone_number: '+33612345678',
      country_code: 'FR',
      old_coverage: [],
      program_coverage: [],
    }).expect(200, { role: 'User' });
    expect(
      (
        await db.query<
          { existing_student: boolean; membership_id: string | null }[]
        >(
          'SELECT existing_student,membership_id FROM onboarding_registrations WHERE user_id=$1',
          [user.id],
        )
      )[0],
    ).toEqual({ existing_student: true, membership_id: null });
  });
  it('rejects overlap, bad ordinals, invalid dates, and injected roles without claiming a phone', async () => {
    const phone = '+21620123453';
    await link(phone);
    const user = await signIn();
    const payload = { ...base, phone_number: phone };
    await post(user.access_token, {
      ...payload,
      program_coverage: [
        { from: { surah: 1, ayah: 7 }, to: { surah: 2, ayah: 3 } },
      ],
    }).expect(422);
    await post(user.access_token, {
      ...payload,
      old_coverage: [
        { from: { surah: 2, ayah: 99999 }, to: { surah: 2, ayah: 99999 } },
      ],
    }).expect(422);
    await post(user.access_token, {
      ...payload,
      birth_date: '2000-02-31',
    }).expect(422);
    await post(user.access_token, { ...payload, role: 'Admin' }).expect(422);
    expect(
      (
        await db.query<{ claimed_by: string | null }[]>(
          'SELECT claimed_by FROM student_roster_links WHERE phone_number=$1',
          [phone],
        )
      )[0].claimed_by,
    ).toBeNull();
    expect(
      await db.query(
        'SELECT user_id FROM onboarding_registrations WHERE user_id=$1',
        [user.id],
      ),
    ).toHaveLength(0);
  });
  it('allows only one successful claim when two accounts submit concurrently', async () => {
    const phone = '+21620123454';
    await link(phone);
    const [a, b] = await Promise.all([signIn(), signIn()]);
    const results = await Promise.all([
      post(a.access_token, { ...base, phone_number: phone }),
      post(b.access_token, { ...base, phone_number: phone }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      (
        await db.query<{ count: number }[]>(
          'SELECT COUNT(*)::int count FROM onboarding_registrations WHERE phone_number=$1',
          [phone],
        )
      )[0].count,
    ).toBe(1);
  });
  it('rejects unauthenticated requests', async () => {
    await http().get('/api/v1/onboarding').expect(401);
  });
});
