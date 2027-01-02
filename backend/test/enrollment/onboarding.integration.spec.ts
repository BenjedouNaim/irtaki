import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import { AppModule } from '../../src/app.module';
import type { TeacherMonitoringUseCase } from '../../src/modules/progress/application/teacher-monitoring.use-case';
import type { TeacherDashboardDto } from '../../src/modules/dashboard/application/get-dashboard/dashboard-response.dto';
import { StudentActivitiesUseCase } from '../../src/modules/progress/application/student-activities.use-case';
import { addDays } from '../../src/shared/calendar/local-date';
import { signInFixture } from '../shared/firebase-fixtures';
import { stopScheduledJobs } from '../shared/scheduled-jobs';

type Activities = Awaited<ReturnType<StudentActivitiesUseCase['execute']>>;
type History = Awaited<ReturnType<StudentActivitiesUseCase['history']>>;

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
    // Keep one listener alive across concurrent Supertest requests.
    await app.listen(0, '127.0.0.1');
    stopScheduledJobs(app);
    db = app.get(DataSource);
    const recitationDay = ((new Date().getUTCDay() + 2) % 7) + 1;
    await db.query(
      `INSERT INTO groups (id,name,gender,recitation_day,enrollment_status,lifecycle_state,teacher_id,created_by)
      SELECT $1,$2,'Male',$3,'Closed','Active', t.id,d.id FROM users t, users d
      WHERE t.email='teacher1@irtaki.tn' AND d.role='Supervisor' AND d.supervisor_scope='Both' LIMIT 1`,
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
      await db.query(
        'DELETE FROM student_weekly_attendance WHERE membership_id IN (SELECT id FROM memberships WHERE group_id=$1)',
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
  it('credits the range only after both sessions and keeps their times immutable', async () => {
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
    expect(memorization.tafsir.completed).toBe(false);
    expect(memorization.page_estimates).toHaveLength(
      memorization.max_end_ayah - memorization.from.ayah + 1,
    );
    expect(memorization.page_estimates[1]).toBeGreaterThan(
      memorization.page_estimates[0],
    );
    const history = () =>
      http().get('/api/v1/me/activities/history').set('Authorization', auth);
    const patchActivity = (body: Record<string, unknown>) =>
      http()
        .patch('/api/v1/me/activities')
        .set('Authorization', auth)
        .send(body);
    const end = Date.now() - 100;
    const timing = {
      started_at: new Date(end - 3_000).toISOString(),
      ended_at: new Date(end).toISOString(),
      duration_seconds: 2, // A pause occurred during the three-second span.
    };
    const repetition = {
      date,
      activity: 'repetition',
      repetitions: 50,
      timing,
    };
    const mark = { date, activity: 'memorization', timing };
    await patchActivity({ ...mark, date: '2000-01-01' }).expect(422);
    await patchActivity({ ...mark, end_ayah: 999 }).expect(422);
    await patchActivity({
      ...mark,
      timing: { ...timing, duration_seconds: 4 },
    }).expect(422);
    await patchActivity({
      date,
      activity: 'memorization',
      completed: true,
    }).expect(422);
    await patchActivity(repetition).expect(422);

    const tafsir = { date, activity: 'tafsir', completed: true };
    await patchActivity({ ...tafsir, end_ayah: 24 }).expect(422);
    await patchActivity({ ...tafsir, date: '2000-01-01' }).expect(422);
    await patchActivity(tafsir)
      .expect(200)
      .expect((r) => {
        const data = r.body as Activities;
        expect(data.memorization).toMatchObject({
          completed: false,
          hifdh: { completed: false },
          repetition: { completed: false },
          tafsir: { completed: true },
        });
        expect(data.progress).toEqual((response.body as Activities).progress);
      });
    await http()
      .get('/api/v1/me/activities')
      .set('Authorization', auth)
      .expect(200)
      .expect((r) => {
        expect((r.body as Activities).memorization?.tafsir.completed).toBe(
          true,
        );
      });

    await patchActivity({ ...mark, end_ayah: memorization.from.ayah })
      .expect(200)
      .expect((r) => {
        const data = r.body as Activities;
        expect(data.memorization).toMatchObject({
          completed: false,
          hifdh: { completed: true, timing },
          repetition: { completed: false, timing: null },
          tafsir: { completed: true },
          to: memorization.from,
        });
        expect(data.progress).toEqual((response.body as Activities).progress);
      });

    const tomorrow = new Date(end + 86_400_000);
    await history()
      .expect(200)
      .expect((r) => {
        expect((r.body as History).summary).toMatchObject({
          counts: { memorization: { completed: 0, expected: 1 } },
          memorized_pages: 0,
        });
      });
    const next = await app
      .get(StudentActivitiesUseCase)
      .execute(user.id, undefined, tomorrow);
    expect(next.memorization).toMatchObject({
      from: memorization.from,
      to: memorization.from,
      completed: false,
      hifdh: { completed: false },
      repetition: { completed: false },
      tafsir: { completed: false },
    });

    const teacher = (await signInFixture(app, 'teacher1@irtaki.tn')).body;
    const teacherAuth = `Bearer ${teacher.access_token}`;
    await http()
      .patch('/api/v1/me/activities')
      .set('Authorization', teacherAuth)
      .send(tafsir)
      .expect(403);
    const [member] = await db.query<{ id: string }[]>(
      'SELECT id FROM memberships WHERE user_id=$1',
      [user.id],
    );
    const roster = () =>
      http()
        .get(`/api/v1/groups/${groupId}/activities`)
        .set('Authorization', teacherAuth);
    await roster()
      .expect(200)
      .expect((r) => {
        const body = r.body as Awaited<
          ReturnType<TeacherMonitoringUseCase['group']>
        >;
        expect(
          body.students.find((s) => s.membership_id === member.id)?.counts
            .memorization.completed,
        ).toBe(0);
      });
    await patchActivity({ ...repetition, repetitions: 49 }).expect(422);
    await patchActivity({ ...tafsir, completed: false }).expect(200);
    await patchActivity({
      date,
      activity: 'memorization',
      end_ayah: memorization.from.ayah + 1,
    }).expect(200);
    await patchActivity(repetition)
      .expect(200)
      .expect((r) => {
        const data = r.body as Activities;
        expect(data.memorization).toMatchObject({
          completed: true,
          repetition: { completed: true, timing },
          tafsir: { completed: false },
        });
        expect(data.progress).not.toEqual(
          (response.body as Activities).progress,
        );
      });
    const retry = await patchActivity({
      ...repetition,
      timing: { ...timing, duration_seconds: 1 },
    }).expect(200);
    expect((retry.body as Activities).memorization?.repetition?.timing).toEqual(
      timing,
    );
    const credited = await history().expect(200);
    expect((credited.body as History).summary).toMatchObject({
      counts: { memorization: { completed: 1, expected: 1 } },
    });
    expect((credited.body as History).summary.memorized_pages).toBeCloseTo(
      memorization.page_estimates[1],
    );
    await http()
      .get(`/api/v1/memberships/${member.id}/activities`)
      .set('Authorization', teacherAuth)
      .expect(200)
      .expect((r) => {
        const teacherWeek = r.body as Awaited<
          ReturnType<TeacherMonitoringUseCase['student']>
        >;
        expect(teacherWeek.summary).toEqual((credited.body as History).summary);
      });

    await roster()
      .expect(200)
      .expect((r) => {
        const body = r.body as Awaited<
          ReturnType<TeacherMonitoringUseCase['group']>
        >;
        expect(
          body.students.find((s) => s.membership_id === member.id)?.counts
            .memorization.completed,
        ).toBe(1);
      });
    await http()
      .get(`/api/v1/memberships/${member.id}/activities`)
      .set('Authorization', teacherAuth)
      .expect(200)
      .expect((r) => {
        const body = r.body as Awaited<
          ReturnType<TeacherMonitoringUseCase['student']>
        >;
        expect(
          body.days.find((d) => d.date === date)?.activity?.memorization,
        ).toMatchObject({
          hifdh: { completed: true, timing },
          repetition: { completed: true, timing },
        });
      });
    const service = app.get(StudentActivitiesUseCase);
    const before = await service.execute(user.id);
    const change = {
      revision: before.coverage.revision,
      old: [{ start_ordinal: 100, end_ordinal: 105 }],
      program: [{ start_ordinal: 1, end_ordinal: 7 }],
    };
    const correct = (token: string, body: object) =>
      http()
        .patch('/api/v1/me/activities/coverage')
        .set('Authorization', token)
        .send(body);
    await correct(teacherAuth, change).expect(403);
    await correct(auth, before.coverage).expect(200);
    expect((await service.execute(user.id)).coverage).toEqual(before.coverage);
    await correct(auth, { ...change, program: change.old }).expect(422);
    await correct(auth, {
      ...change,
      old: [{ start_ordinal: 7, end_ordinal: 6215 }],
    }).expect(422);
    const responses = await Promise.all([
      correct(auth, change),
      correct(auth, change),
    ]);
    expect(responses.map((x) => x.status).sort()).toEqual([200, 409]);
    const updated = await service.execute(user.id);
    expect(updated.coverage).toMatchObject({
      old: change.old,
      program: change.program,
    });
    // Ordinal 100 is now covered. Only the available endpoints change.
    expect(updated.memorization).toEqual({
      ...before.memorization,
      max_end_ayah: 92,
      page_estimates: before.memorization?.page_estimates.slice(
        0,
        93 - memorization.from.ayah,
      ),
    });
    await patchActivity({
      date,
      activity: 'memorization',
      end_ayah: 93,
    }).expect(422);
    expect(updated.cycle.start_date).toBe(date);
    expect(updated.recent.ranges).not.toEqual(before.recent.ranges);
    const correctedWeek = (await history().expect(200)).body as History;
    expect(
      correctedWeek.days.find((d) => d.date === date)?.activity?.memorization,
    ).toEqual(
      (credited.body as History).days.find((d) => d.date === date)?.activity
        ?.memorization,
    );
    await http()
      .get('/api/v1/memberships/' + member.id + '/activities')
      .set('Authorization', teacherAuth)
      .expect(200)
      .expect((r) =>
        expect(r.body).toMatchObject({
          progress: updated.progress,
          days: correctedWeek.days,
        }),
      );
    const nextDate = addDays(date, 1);
    const afterCorrection = await service.execute(
      user.id,
      undefined,
      new Date(nextDate + 'T12:00:00Z'),
    );
    expect(afterCorrection.cycle.start_date).toBe(nextDate);
    expect(afterCorrection.memorization?.from).toEqual({ surah: 2, ayah: 1 });
    expect(afterCorrection.coverage.program).toEqual(change.program);
    await correct(auth, {
      ...change,
      revision: updated.coverage.revision,
      old: [],
      program: [],
    }).expect(200);
    expect((await service.execute(user.id)).coverage).toMatchObject({
      old: [],
      program: [],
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
    const history = () =>
      http().get('/api/v1/me/activities/history').set('Authorization', token);
    await http()
      .patch('/api/v1/me/activities')
      .set('Authorization', token)
      .send({ date: plan.date, activity: 'rotating', completed: true })
      .expect(200)
      .expect((r) => {
        expect((r.body as Activities).rotating.completed).toBe(true);
        expect((r.body as Activities).recent.completed).toBe(false);
      });
    await history()
      .expect(200)
      .expect((r) => {
        const { recent, rotating } = (r.body as History).summary.reviewed_pages;
        expect(recent).toBe(0);
        expect(rotating).toBeCloseTo(plan.rotating.pages, 1);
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
    const studentWeek = (await history().expect(200)).body as History;
    expect(studentWeek.summary.reviewed_pages.recent).toBeCloseTo(
      plan.recent.pages,
      1,
    );
    const [member] = await db.query<Array<{ id: string }>>(
      'SELECT id FROM memberships WHERE user_id=$1',
      [student.id],
    );
    const staff = await db.query<Array<{ email: string }>>(
      "SELECT email FROM users WHERE email = 'teacher1@irtaki.tn' OR role='Supervisor'",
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
        .expect(person.email === 'teacher1@irtaki.tn' ? 403 : 200);
      if (person.email !== 'teacher1@irtaki.tn') {
        for (const path of [
          `/api/v1/groups/${groupId}/activities`,
          `/api/v1/memberships/${member.id}/activities`,
        ])
          await http()
            .get(path)
            .set('Authorization', `Bearer ${body.access_token}`)
            .expect(body.supervisor_scope === 'Female' ? 403 : 200);
      }
      if (person.email === 'teacher1@irtaki.tn')
        await http()
          .get(`/api/v1/memberships/${member.id}/performance`)
          .set('Authorization', `Bearer ${body.access_token}`)
          .expect(404);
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
        expect(result.summary.reviewed_pages).toEqual(
          studentWeek.summary.reviewed_pages,
        );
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
    await post(user.access_token, { ...payload, role: 'Supervisor' }).expect(
      422,
    );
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

  it('returns only the signed-in student’s history and distinguishes absent from unrecorded', async () => {
    const path = '/api/v1/me/activities/history';
    await http().get(path).expect(401);
    const student = await signIn();
    const auth = `Bearer ${student.access_token}`;
    const history = (offset: number) =>
      http()
        .get(path)
        .query({ week_offset: offset })
        .set('Authorization', auth);
    await history(0).expect(403);
    const phone = '+21620123462';
    await link(phone);
    await post(student.access_token, { ...base, phone_number: phone }).expect(
      200,
    );
    const response = await history(0).expect(200);
    const current = response.body as History;
    expect(current).toMatchObject({
      attendance: null,
      has_previous: false,
      week_offset: 0,
    });
    expect(current.days).toHaveLength(7);
    expect(
      current.days.find((day) => day.date === current.today)?.activity,
    ).toBeTruthy();
    expect(
      current.days
        .filter((day) => day.date > current.today)
        .every((day) => day.activity === null),
    ).toBe(true);
    await history(1).expect(422);
    await history(-1).expect(422);

    const previousWeek = addDays(current.week_start, -7);
    const [membership] = await db.query<{ id: string }[]>(
      `WITH changed AS (
         UPDATE memberships SET started_at=$1 WHERE user_id=$2 RETURNING id
       ) SELECT id FROM changed`,
      [previousWeek, student.id],
    );
    await db.query(
      `INSERT INTO student_weekly_attendance (membership_id,week_start,present)
       VALUES ($1,$2,false), ($1,$3,true)`,
      [membership.id, current.week_start, previousWeek],
    );
    await history(0)
      .expect(200)
      .expect((r) =>
        expect(r.body).toMatchObject({ attendance: false, has_previous: true }),
      );
    await history(1)
      .expect(200)
      .expect((r) => {
        const past = r.body as History;
        expect(past).toMatchObject({
          attendance: true,
          week_start: previousWeek,
          has_previous: false,
        });
        expect(past.days[0].activity?.memorization?.from).toEqual({
          surah: 2,
          ayah: 24,
        });
      });

    const otherStudent = await signIn();
    const otherPhone = '+21620123463';
    await link(otherPhone);
    await post(otherStudent.access_token, {
      ...base,
      phone_number: otherPhone,
    }).expect(200);
    await http()
      .get(path)
      .query({ membership_id: membership.id })
      .set('Authorization', `Bearer ${otherStudent.access_token}`)
      .expect(200)
      .expect((r) => expect(r.body).toMatchObject({ attendance: null }));
    const { body: teacher } = await signInFixture(app, 'teacher1@irtaki.tn');
    const teacherAuth = `Bearer ${teacher.access_token}`;
    await http()
      .get(`/api/v1/memberships/${membership.id}/activities`)
      .query({ week_offset: 1 })
      .set('Authorization', teacherAuth)
      .expect(200)
      .expect((r) => expect(r.body).toMatchObject({ attendance: true }));
    await http().get(path).set('Authorization', teacherAuth).expect(403);

    const attendancePath = `/api/v1/groups/${groupId}/attendance`;
    type Attendance = Awaited<
      ReturnType<TeacherMonitoringUseCase['attendance']>
    >;
    const readAttendance = (offset: number) =>
      http()
        .get(attendancePath)
        .query({ week_offset: offset })
        .set('Authorization', teacherAuth);
    const saveAttendance = (
      week: string,
      students: { membership_id: string; present: boolean }[],
      authorization = teacherAuth,
    ) =>
      http()
        .put(attendancePath)
        .set('Authorization', authorization)
        .send({ week_start: week, students });
    const past = (await readAttendance(1).expect(200)).body as Attendance;
    expect(past).toMatchObject({
      week_start: previousWeek,
      saved: true,
      has_previous: false,
    });
    expect(past.students).toEqual([
      expect.objectContaining({ membership_id: membership.id, present: true }),
    ]);
    await http()
      .get(`/api/v1/groups/${groupId}/activities`)
      .query({ week_offset: 1 })
      .set('Authorization', teacherAuth)
      .expect(200)
      .expect((r) =>
        expect(r.body).toMatchObject({
          week_start: previousWeek,
          students: [{ membership_id: membership.id }],
        }),
      );

    const correction = [{ membership_id: membership.id, present: false }];
    const { body: unassignedTeacher } = await signInFixture(
      app,
      'teacher2@irtaki.tn',
    );
    await http()
      .get(attendancePath)
      .set('Authorization', `Bearer ${unassignedTeacher.access_token}`)
      .expect(403);
    await saveAttendance(
      previousWeek,
      correction,
      `Bearer ${unassignedTeacher.access_token}`,
    ).expect(403);
    await saveAttendance(previousWeek, correction, auth).expect(403);
    await saveAttendance(addDays(current.week_start, 7), correction).expect(
      422,
    );
    await saveAttendance(addDays(previousWeek, 1), correction).expect(422);
    await saveAttendance(previousWeek, [
      { membership_id: uuidv7(), present: false },
    ]).expect(409);
    await readAttendance(1)
      .expect(200)
      .expect((r) =>
        expect((r.body as Attendance).students[0].present).toBe(true),
      );
    await saveAttendance(previousWeek, correction).expect(200);
    await history(1)
      .expect(200)
      .expect((r) => expect(r.body).toMatchObject({ attendance: false }));

    const roster = (await readAttendance(0).expect(200)).body as Attendance;
    const marks = roster.students.map(({ membership_id }) => ({
      membership_id,
      present: membership_id === membership.id,
    }));
    expect(roster.students.some(({ present }) => present === null)).toBe(true);
    await saveAttendance(roster.week_start, marks.slice(1)).expect(409);
    await saveAttendance(roster.week_start, marks).expect(200);
    const reopened = (await readAttendance(0).expect(200)).body as Attendance;
    expect(reopened.saved).toBe(true);
    expect(
      reopened.students.map(({ membership_id, present }) => ({
        membership_id,
        present,
      })),
    ).toEqual(marks);
    await history(0)
      .expect(200)
      .expect((r) => expect(r.body).toMatchObject({ attendance: true }));
    await http()
      .get(path)
      .set('Authorization', `Bearer ${otherStudent.access_token}`)
      .expect(200)
      .expect((r) => expect(r.body).toMatchObject({ attendance: false }));
  });
  it('reviews completed requests, assigns once and restricts supervision to scoped reads', async () => {
    const admin = await signInFixture(app, 'admin@irtaki.tn');
    const supervisor = await signIn(),
      candidate = await signIn(),
      unfinished = await signIn();
    await db.query(
      "UPDATE users SET role='Supervisor',supervisor_scope='Female' WHERE id=$1",
      [supervisor.id],
    );
    const auth = 'Bearer ' + admin.body.access_token,
      other = 'Bearer ' + supervisor.access_token;
    await post(candidate.access_token, {
      ...base,
      phone_number: '+21621111111',
      existing_student: false,
      program_coverage: [],
    }).expect(200);
    const review = '/api/v1/onboarding/' + candidate.id;
    await http().get(review).set('Authorization', other).expect(404);
    await http().get(review).set('Authorization', auth).expect(200);
    await http()
      .get('/api/v1/onboarding/' + unfinished.id)
      .set('Authorization', auth)
      .expect(404);
    const list = async () =>
      (
        await http()
          .get('/api/v1/users?view=requests&limit=100')
          .set('Authorization', auth)
          .expect(200)
      ).body as { data: { id: string }[] };
    expect((await list()).data.map((r) => r.id)).toContain(candidate.id);
    expect((await list()).data.map((r) => r.id)).not.toContain(unfinished.id);
    const place = (token: string) =>
      http()
        .patch(review + '/group')
        .set('Authorization', token)
        .send({ group_id: groupId });
    await place(other).expect(404);
    const attempts = await Promise.all([place(auth), place(auth)]);
    expect(attempts.map((a) => a.status).sort()).toEqual([200, 409]);
    expect((await list()).data.map((r) => r.id)).not.toContain(candidate.id);
    const [member] = await db.query<{ id: string }[]>(
      'SELECT id FROM memberships WHERE user_id=$1',
      [candidate.id],
    );
    const attendance = '/api/v1/groups/' + groupId + '/attendance';
    for (const path of [
      attendance,
      '/api/v1/groups/' + groupId + '/activities',
      '/api/v1/memberships/' + member.id + '/activities',
    ]) {
      await http().get(path).set('Authorization', other).expect(403);
      await http().get(path).set('Authorization', auth).expect(200);
    }
    await http()
      .put(attendance)
      .set('Authorization', auth)
      .send({})
      .expect(403);

    const next = uuidv7();
    await db.query(
      `INSERT INTO groups(id,name,gender,recitation_day,teacher_id,created_by)
    SELECT $1,$2,gender,recitation_day % 7 + 1,teacher_id,created_by FROM groups WHERE id=$3`,
      [next, 'Transfer ' + next, groupId],
    );
    try {
      const move = (from: string, to: string) =>
        http()
          .patch(review + '/group')
          .set('Authorization', auth)
          .send({ group_id: to, from_group_id: from });
      await db.query(
        'UPDATE memberships SET started_at=CURRENT_DATE-28 WHERE id=$1',
        [member.id],
      );
      const prior = await http()
        .get(attendance + '?week_offset=1')
        .set('Authorization', auth)
        .expect(200);
      const original = (prior.body as { week_start: string }).week_start;
      await db.query(
        'INSERT INTO student_weekly_attendance VALUES ($1,$2,false)',
        [member.id, original],
      );
      await move(groupId, next).expect(200, { membership_id: member.id });
      const afterTransfer = async (present: boolean) => {
        const roster = await http()
          .get('/api/v1/groups/' + next + '/attendance?week_offset=1')
          .set('Authorization', auth)
          .expect(200);
        expect(roster.body).toMatchObject({
          students: [{ membership_id: member.id, present }],
        });
        for (const [path, token] of [
          ['/api/v1/memberships/' + member.id + '/activities', auth],
          ['/api/v1/me/activities/history', 'Bearer ' + candidate.access_token],
        ]) {
          await http()
            .get(path + '?week_offset=1')
            .set('Authorization', token)
            .expect(200)
            .expect((r) =>
              expect(r.body).toMatchObject({ attendance: present }),
            );
        }
      };
      await afterTransfer(false);
      await db.query(
        'INSERT INTO student_weekly_attendance VALUES ($1,$2,true)',
        [member.id, addDays(original, 1)],
      );
      await afterTransfer(true);
      await move(groupId, next).expect(409);
      await move(next, groupId).expect(200, { membership_id: member.id });
    } finally {
      await db.query('UPDATE memberships SET group_id=$1 WHERE group_id=$2', [
        groupId,
        next,
      ]);
      await db.query('DELETE FROM groups WHERE id=$1', [next]);
    }
  });
  it('replans unfinished work now, preserves completed revision and starts the cycle today', async () => {
    const phone = '+21620123987';
    await link(phone);
    const student = await signIn();
    await post(student.access_token, { ...base, phone_number: phone }).expect(
      200,
    );
    const service = app.get(StudentActivitiesUseCase);
    const initial = await service.execute(student.id);
    const date = initial.date;
    await service.execute(student.id, {
      date,
      activity: 'memorization',
      end_ayah: 24,
    });
    await service.correct(student.id, {
      revision: initial.coverage.revision,
      old: [],
      program: [{ start_ordinal: 1, end_ordinal: 500 }],
    });
    const updated = await service.execute(student.id);
    expect(updated.cycle).toMatchObject({
      start_date: date,
      day: 1,
      length: 2,
    });
    expect(updated.memorization?.from).not.toEqual(initial.memorization?.from);
    expect(updated.memorization?.to.ayah).toBeGreaterThanOrEqual(
      updated.memorization!.from.ayah,
    );
    expect(updated.recent.ranges).not.toEqual(initial.recent.ranges);
    expect(updated.rotating.ranges.length).toBeGreaterThan(0);
    const tomorrow = new Date(addDays(date, 1) + 'T12:00:00Z');
    expect(
      (await service.execute(student.id, undefined, tomorrow)).cycle.day,
    ).toBe(2);
    await service.execute(student.id, {
      date,
      activity: 'recent',
      completed: true,
    });
    await service.correct(student.id, {
      revision: updated.coverage.revision,
      old: [],
      program: [],
    });
    const empty = await service.execute(student.id);
    expect(empty.recent).toEqual({ ...updated.recent, completed: true });
    expect(empty.rotating.ranges).toEqual([]);
    expect(empty.memorization?.from).toEqual({ surah: 2, ayah: 1 });
    const undone = await service.execute(student.id, {
      date,
      activity: 'recent',
      completed: false,
    });
    expect(undone.recent.ranges).toEqual([]);
    const end = Date.now() - 100;
    const timing = {
      started_at: new Date(end - 3000).toISOString(),
      ended_at: new Date(end).toISOString(),
      duration_seconds: 2,
    };
    await service.execute(student.id, {
      date,
      activity: 'memorization',
      timing,
    });
    const done = await service.execute(student.id, {
      date,
      activity: 'repetition',
      repetitions: 50,
      timing,
    });
    const refreshed = await service.execute(student.id);
    expect(refreshed.memorization).toEqual(done.memorization);
    expect(refreshed.recent.ranges).toEqual([]);
    expect(refreshed.coverage.program.length).toBe(1);
    const next = await service.execute(student.id, undefined, tomorrow);
    expect(next.recent.ranges.length).toBeGreaterThan(0);
    expect(next.coverage.program).toEqual(refreshed.coverage.program);
  });
  it('keeps the previous local day editable across midnight and persists a confirmed advance', async () => {
    const phone = '+21620123985';
    await link(phone);
    const student = await signIn();
    await post(student.access_token, { ...base, phone_number: phone }).expect(
      200,
    );
    const service = app.get(StudentActivitiesUseCase);
    const original = await service.execute(student.id);
    const date = original.date;
    const next = addDays(date, 1);
    const morning = new Date(next + 'T08:15:00+01:00');
    const get = () => service.execute(student.id, undefined, morning, date);
    expect((await get()).date).toBe(date);
    const advance = () =>
      service.execute(student.id, { date, activity: 'advance' }, morning);
    await expect(advance()).rejects.toMatchObject({ status: 422 });
    for (const offset of [-1, 2])
      await expect(
        service.execute(
          student.id,
          { date: addDays(date, offset), activity: 'recent', completed: true },
          morning,
        ),
      ).rejects.toMatchObject({ status: 422 });
    await service.execute(
      student.id,
      {
        date,
        activity: 'memorization',
        timing: {
          started_at: date + 'T23:50:00+01:00',
          ended_at: next + 'T00:10:00+01:00',
          duration_seconds: 1200,
        },
      },
      morning,
    );
    await service.execute(
      student.id,
      {
        date,
        activity: 'repetition',
        repetitions: 50,
        timing: {
          started_at: next + 'T07:50:00+01:00',
          ended_at: next + 'T08:10:00+01:00',
          duration_seconds: 1200,
        },
      },
      morning,
    );
    expect((await get()).memorization?.completed).toBe(true);
    for (const completed of [true, false, true]) {
      const result = await service.execute(
        student.id,
        { date, activity: 'recent', completed },
        morning,
      );
      expect(result.recent.completed).toBe(completed);
    }
    expect((await get()).memorization?.tafsir.completed).toBe(false);
    expect((await advance()).date).toBe(next);
    expect((await get()).date).toBe(next);
    await expect(
      service.execute(
        student.id,
        { date, activity: 'recent', completed: false },
        morning,
      ),
    ).rejects.toMatchObject({ status: 422 });
    // Even if a timezone change makes the closed date today's local date again.
    await expect(
      service.execute(
        student.id,
        { date, activity: 'recent', completed: false },
        new Date(date + 'T22:00:00+01:00'),
      ),
    ).rejects.toMatchObject({ status: 422 });
  });
  it('changes direction alone and retains it on later coverage edits from older clients', async () => {
    const phone = '+21620123984';
    await link(phone);
    const user = await signIn();
    await post(user.access_token, {
      ...base,
      phone_number: phone,
      program_coverage: [],
    }).expect(200);
    const auth = 'Bearer ' + user.access_token;
    const service = app.get(StudentActivitiesUseCase);
    const read = () => service.execute(user.id);
    const patch = (body: object) =>
      http()
        .patch('/api/v1/me/activities/coverage')
        .set('Authorization', auth)
        .send(body);
    const initial = await read();
    expect(initial.coverage.memorization_direction).toBe('forward');
    expect(initial.memorization?.from.surah).toBe(2);
    await http()
      .post('/api/v1/onboarding/memorization-preview')
      .set('Authorization', auth)
      .send({ old_coverage: base.old_coverage, program_coverage: [] })
      .expect(200);
    await patch({
      ...initial.coverage,
      memorization_direction: 'invalid',
    }).expect(422);
    await patch({
      ...initial.coverage,
      memorization_direction: 'reverse',
    }).expect(200);
    const reversed = await read();
    expect(reversed.coverage.memorization_direction).toBe('reverse');
    expect(reversed.memorization?.from).toEqual({ surah: 114, ayah: 1 });
    expect(reversed.progress).toEqual(initial.progress);
    await patch(initial.coverage).expect(409);
    await patch({
      revision: reversed.coverage.revision,
      old: [],
      program: [],
    }).expect(200);
    const after = await read();
    expect(after.coverage.memorization_direction).toBe('reverse');
    await patch({
      ...after.coverage,
      memorization_direction: 'forward',
    }).expect(200);
    expect((await read()).memorization?.from.surah).toBe(2);
    const tomorrow = new Date(addDays(initial.date, 1) + 'T12:00:00+01:00');
    const next = await service.execute(user.id, undefined, tomorrow);
    await service.correct(
      user.id,
      { ...next.coverage, memorization_direction: 'reverse' },
      tomorrow,
    );
    const history = await service.history(user.id, 0);
    expect(
      history.days.find((d) => d.date === initial.date)?.activity?.memorization
        ?.from.surah,
    ).toBe(2);
    expect(
      (await service.execute(user.id, undefined, tomorrow)).coverage
        .memorization_direction,
    ).toBe('reverse');
  });
  it('archives without deleting history, limits access and restores the same membership once', async () => {
    const phone = '+21620123671';
    await link(phone);
    const student = await signIn();
    await post(student.access_token, { ...base, phone_number: phone }).expect(
      200,
    );
    const [member] = await db.query<{ id: string }[]>(
      'SELECT id FROM memberships WHERE user_id=$1',
      [student.id],
    );
    const admin = (await signInFixture(app, 'admin@irtaki.tn')).body;
    const teacher = (await signInFixture(app, 'teacher1@irtaki.tn')).body;
    const scoped = await signIn();
    const scope = (gender: string) =>
      db.query(
        "UPDATE users SET role='Supervisor', supervisor_scope=$2 WHERE id=$1",
        [scoped.id, gender],
      );
    const path = '/api/v1/onboarding/' + student.id;
    const change = (token: string, archived: boolean, group = groupId) =>
      http()
        .patch(path + '/archive')
        .set('Authorization', 'Bearer ' + token)
        .send({ membership_id: member.id, group_id: group, archived });
    const get = (token: string, url: string) =>
      http()
        .get('/api/v1/' + url)
        .set('Authorization', 'Bearer ' + token);
    const history = 'memberships/' + member.id + '/activities';
    const before = await get(student.access_token, 'me/activities').expect(200);
    await scope('Female');
    await change(scoped.access_token, true).expect(404);
    for (const caller of [student, teacher])
      await change(caller.access_token, true).expect(403);
    await scope('Male');
    await change(scoped.access_token, true).expect(200);
    await change(scoped.access_token, true).expect(409);
    await get(student.access_token, 'onboarding').expect(200, {
      completed: true,
      archived: true,
    });
    await get(student.access_token, 'me/activities').expect(403);
    await get(teacher.access_token, history).expect(403);
    await get(scoped.access_token, history)
      .expect(200)
      .expect((r) =>
        expect(r.body).toMatchObject({
          archived_on: expect.any(String) as string,
          progress: (before.body as Activities).progress,
        }),
      );
    const list = async (token: string, view: string) =>
      (
        (await get(token, 'users?view=' + view + '&limit=100').expect(200))
          .body as { data: { id: string }[] }
      ).data.map((u) => u.id);
    expect(await list(scoped.access_token, 'archived')).toContain(student.id);
    for (const view of ['assigned', 'requests'])
      expect(await list(admin.access_token, view)).not.toContain(student.id);
    await http()
      .patch(path + '/group')
      .set('Authorization', 'Bearer ' + admin.access_token)
      .send({ group_id: groupId })
      .expect(409);
    await scope('Female');
    expect(await list(scoped.access_token, 'archived')).not.toContain(
      student.id,
    );
    await get(scoped.access_token, history).expect(403);
    await change(scoped.access_token, false).expect(404);
    await change(admin.access_token, false, uuidv7()).expect(404);
    const pair = await Promise.all([
      change(admin.access_token, false),
      change(admin.access_token, false),
    ]);
    expect(pair.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await list(admin.access_token, 'archived')).not.toContain(
      student.id,
    );
    await get(student.access_token, 'me/activities')
      .expect(200)
      .expect((r) =>
        expect((r.body as Activities).progress).toEqual(
          (before.body as Activities).progress,
        ),
      );
    await get(teacher.access_token, history).expect(200);
    // A student who also supervises keeps that independent role while away.
    await db.query("UPDATE users SET supervisor_scope='Male' WHERE id=$1", [
      student.id,
    ]);
    await http()
      .patch(path + '/archive')
      .set('Authorization', 'Bearer ' + student.access_token)
      .set('X-Active-Role', 'Supervisor')
      .send({ group_id: groupId, membership_id: member.id, archived: true })
      .expect(409);
    await change(admin.access_token, true).expect(200);
    expect(
      await db.query('SELECT role,supervisor_scope FROM users WHERE id=$1', [
        student.id,
      ]),
    ).toEqual([{ role: 'Supervisor', supervisor_scope: 'Male' }]);
    await db.query(
      'UPDATE memberships SET started_at=current_date-16,ended_at=current_date-12 WHERE id=$1',
      [member.id],
    );
    await scope('Male');
    await change(scoped.access_token, false).expect(200);
    expect(
      await db.query('SELECT role,supervisor_scope FROM users WHERE id=$1', [
        student.id,
      ]),
    ).toEqual([{ role: 'Student', supervisor_scope: 'Male' }]);
    const { body } = (await get(
      teacher.access_token,
      history + '?week_offset=1',
    ).expect(200)) as { body: { days: { date: string; activity: unknown }[] } };
    expect(
      body.days.filter((day) => day.activity === null).length,
    ).toBeGreaterThanOrEqual(4);
  });
  it('limits coverage reads and writes to supervisors in scope and detects concurrent student edits', async () => {
    const phone = '+21620123983';
    await link(phone);
    const student = await signIn();
    await post(student.access_token, { ...base, phone_number: phone }).expect(
      200,
    );
    const [member] = await db.query<Array<{ id: string }>>(
      'SELECT id FROM memberships WHERE user_id=$1',
      [student.id],
    );
    const path = '/api/v1/memberships/' + member.id + '/activities/coverage';
    const teacher = (await signInFixture(app, 'teacher1@irtaki.tn')).body;
    const both = (await signInFixture(app, 'admin@irtaki.tn')).body;
    const scoped = await signIn();
    const get = (token: string) =>
      http()
        .get(path)
        .set('Authorization', 'Bearer ' + token);
    const save = (token: string, body: object) =>
      http()
        .patch(path)
        .set('Authorization', 'Bearer ' + token)
        .send(body);
    const setScope = (scope: string) =>
      db.query(
        "UPDATE users SET role='Supervisor',supervisor_scope=$2 WHERE id=$1",
        [scoped.id, scope],
      );
    await setScope('Male');
    const first = (await get(scoped.access_token).expect(200)).body as {
      date: string;
      coverage: Activities['coverage'];
    };
    const change = {
      ...first.coverage,
      date: first.date,
      memorization_direction: 'reverse',
    };
    for (const denied of [teacher, student]) {
      await get(denied.access_token).expect(403);
      await save(denied.access_token, change).expect(403);
    }
    await setScope('Female');
    await get(scoped.access_token).expect(403);
    await save(scoped.access_token, change).expect(403);
    await setScope('Male');
    await save(scoped.access_token, change).expect(200);
    const service = app.get(StudentActivitiesUseCase);
    expect(
      (await service.execute(student.id)).coverage.memorization_direction,
    ).toBe('reverse');
    await save(both.access_token, change).expect(409);
    const second = (await get(both.access_token).expect(200))
      .body as typeof first;
    await save(both.access_token, {
      ...second.coverage,
      date: second.date,
      program: [],
    }).expect(200);
    expect((await service.execute(student.id)).coverage.program).toEqual([]);
    await save(scoped.access_token, {
      ...second.coverage,
      date: second.date,
    }).expect(409);
  });
  it('restores a custom portion, locks its start at hifdh and continues after its actual end', async () => {
    const phone = '+21620123982';
    await link(phone);
    const user = await signIn();
    await post(user.access_token, {
      ...base,
      phone_number: phone,
      old_coverage: [
        ...base.old_coverage,
        { from: { surah: 3, ayah: 56 }, to: { surah: 3, ayah: 57 } },
      ],
    }).expect(200);
    const service = app.get(StudentActivitiesUseCase);
    const { date } = await service.execute(user.id);
    const patch = (body: object) =>
      http()
        .patch('/api/v1/me/activities')
        .set('Authorization', 'Bearer ' + user.access_token)
        .send({ date, activity: 'memorization', ...body });
    const custom = { surah: 3, start_ayah: 50, end_ayah: 55 };
    for (const fields of [
      { surah: 3, end_ayah: 55 },
      { ...custom, surah: 115 },
      { ...custom, start_ayah: 0 },
      { ...custom, end_ayah: 56 },
      { ...custom, end_ayah: 58 },
      { ...custom, start_ayah: 56, end_ayah: 58 },
      { ...custom, end_ayah: 49 },
      { ...custom, surah: 114 },
      { surah: 2, start_ayah: 23, end_ayah: 25 },
      { ...custom, activity: 'recent', completed: true },
    ])
      await patch(fields).expect(422);
    await patch(custom)
      .expect(200)
      .expect((r) =>
        expect(
          (r.body as Activities).memorization?.page_estimates,
        ).toHaveLength(6),
      )
      .expect((r) =>
        expect((r.body as Activities).memorization).toMatchObject({
          from: { surah: 3, ayah: 50 },
          to: { surah: 3, ayah: 55 },
          max_end_ayah: 55,
        }),
      );
    const expected = {
      from: { surah: 3, ayah: 50 },
      to: { surah: 3, ayah: 55 },
    };
    expect((await service.execute(user.id)).memorization).toMatchObject(
      expected,
    );
    const future = async () => {
      for (let offset = 1; offset <= 3; offset++) {
        const plan = await service.execute(
          user.id,
          undefined,
          new Date(addDays(date, offset) + 'T12:00:00+01:00'),
        );
        if (!plan.recitation) return plan.memorization;
      }
    };
    expect(await future()).toMatchObject(expected);
    // Cross a full week without recording any more work, including recitation day.
    const later = await service.execute(
      user.id,
      undefined,
      new Date(addDays(date, 7) + 'T12:00:00+01:00'),
    );
    expect(later.memorization).toMatchObject(expected);
    const now = new Date(date + 'T20:00:00+01:00');
    const timing = {
      started_at: date + 'T10:00:00+01:00',
      ended_at: date + 'T10:30:00+01:00',
      duration_seconds: 1800,
    };
    await service.execute(
      user.id,
      { date, activity: 'memorization', timing },
      now,
    );
    expect(await future()).toMatchObject({
      ...expected,
      hifdh: { completed: false },
      repetition: { completed: false },
    });
    await patch({ ...custom, start_ayah: 51 }).expect(422);
    await patch({ end_ayah: 54 }).expect(200);
    await patch({ end_ayah: 56 }).expect(422);
    await service.execute(
      user.id,
      { date, activity: 'repetition', timing, repetitions: 50 },
      now,
    );
    await patch({ ...custom, surah: 4 }).expect(422);
    await patch({ end_ayah: 55 }).expect(200);
    expect(
      (await service.history(user.id, 0, now)).days.find((d) => d.date === date)
        ?.activity?.memorization,
    ).toMatchObject({ ...expected, completed: true });
    expect((await future())?.from).toEqual({ surah: 3, ayah: 58 });
  });
});
