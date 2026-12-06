import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import { AppModule } from '../../src/app.module';
import { signInFixture } from '../shared/firebase-fixtures';
import { stopScheduledJobs } from '../shared/scheduled-jobs';

const base = {
  existing_student: true,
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
    await db.query(
      `INSERT INTO groups (id,name,gender,recitation_day,enrollment_status,lifecycle_state,teacher_id,assistant_id,created_by)
      SELECT $1,$2,'Male',7,'Closed','Active', t.id,a.id,d.id FROM users t, users a, users d
      WHERE t.email='teacher1@irtaki.tn' AND a.email='assistant1@irtaki.tn' AND d.role='Admin'`,
      [groupId, `Onboarding ${groupId}`],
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
