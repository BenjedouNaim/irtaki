import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { signInFixture } from '../shared/firebase-fixtures';

describe('Supervisor access follows gender, independent of assignments', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  const suffix = '@scope-test.example';
  const groups = { Male: randomUUID(), Female: randomUUID() };
  const membership = randomUUID();
  const ids: Record<string, string> = {};
  const tokens: Record<string, string> = {};
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        errorHttpStatusCode: 422,
      }),
    );
    await app.init();
    db = app.get(DataSource);
    // Sign in first. Groups created afterwards must be visible without assigning staff.
    for (const scope of ['Male', 'Female', 'Both']) {
      const { body } = await signInFixture(app, scope.toLowerCase() + suffix);
      tokens[scope] = 'Bearer ' + body.access_token;
      ids[scope] = body.id;
      await db.query(
        "UPDATE users SET role='Supervisor',supervisor_scope=$1 WHERE id=$2",
        [scope, body.id],
      );
    }
    for (const gender of ['Male', 'Female'] as const) {
      for (const role of ['User', 'Teacher', 'Student']) {
        const key = gender + role;
        const { body } = await signInFixture(app, key.toLowerCase() + suffix);
        ids[key] = body.id;
        await db.query('UPDATE users SET role=$1,gender=$2 WHERE id=$3', [
          role,
          gender,
          body.id,
        ]);
      }
      await db.query(
        'INSERT INTO groups (id,name,gender,recitation_day,teacher_id,created_by) VALUES ($1,$2,$3,3,$4,$5)',
        [
          groups[gender],
          'Scope ' + groups[gender],
          gender,
          ids[gender + 'Teacher'],
          ids.Both,
        ],
      );
    }
    await db.query(
      "INSERT INTO memberships(id,user_id,group_id,state,started_at) VALUES($1,$2,$3,'Active',CURRENT_DATE)",
      [membership, ids.FemaleStudent, groups.Female],
    );
  });
  afterAll(async () => {
    if (db?.isInitialized) {
      await db.query('DELETE FROM memberships WHERE id=$1', [membership]);
      await db.query('DELETE FROM groups WHERE id=ANY($1::uuid[])', [
        Object.values(groups),
      ]);
      await db.query('DELETE FROM users WHERE email LIKE $1', ['%' + suffix]);
    }
    await app.close();
  });
  function get(path: string, scope: string) {
    return request(app.getHttpServer())
      .get('/api/v1/' + path)
      .set('Authorization', tokens[scope]);
  }
  it.each(['Male', 'Female'] as const)(
    'filters %s collections, counts, and direct access',
    async (scope) => {
      const other = scope === 'Male' ? 'Female' : 'Male';
      const result = await get('groups', scope).expect(200);
      const rows = (result.body as { data: { id: string; gender: string }[] })
        .data;
      expect(rows).toContainEqual(
        expect.objectContaining({ id: groups[scope] }),
      );
      expect(rows.every((g) => g.gender === scope)).toBe(true);
      const dashboard = await get('me/dashboard', scope).expect(200);
      expect(dashboard.body).toMatchObject({
        data: { group_count: rows.length },
      });
      const users = await get('users?role=User&limit=100', scope).expect(200);
      const listed = (users.body as { data: { id: string }[] }).data.map(
        (u) => u.id,
      );
      expect(listed).toContain(ids[scope + 'User']);
      expect(listed).not.toContain(ids[other + 'User']);
      await get('groups/' + groups[scope], scope).expect(200);
      await get('groups/' + groups[other], scope).expect(403);
      await get('groups/' + groups[other] + '/memberships', scope).expect(403);
      await request(app.getHttpServer())
        .patch('/api/v1/groups/' + groups[other])
        .set('Authorization', tokens[scope])
        .send({ name: 'forbidden' })
        .expect(403);
      await request(app.getHttpServer())
        .patch('/api/v1/groups/' + groups[scope] + '/staff')
        .set('Authorization', tokens[scope])
        .send({ teacher_id: ids[other + 'Teacher'] })
        .expect(403);
      await request(app.getHttpServer())
        .post('/api/v1/groups')
        .set('Authorization', tokens[scope])
        .send({
          name: 'forbidden',
          gender: other,
          teacher_id: ids[scope + 'Teacher'],
          recitation_day: 4,
        })
        .expect(403);
      await request(app.getHttpServer())
        .patch('/api/v1/users/' + ids[scope + 'User'] + '/role')
        .set('Authorization', tokens[scope])
        .send({ role: 'Supervisor', supervisor_scope: 'Both' })
        .expect(403);
      await request(app.getHttpServer())
        .patch('/api/v1/users/' + ids[other + 'User'] + '/role')
        .set('Authorization', tokens[scope])
        .send({ role: 'Teacher' })
        .expect(403);
    },
  );
  it('protects nested membership reads and writes', async () => {
    await get('memberships/' + membership + '/progress', 'Male').expect(403);
    await request(app.getHttpServer())
      .delete('/api/v1/memberships/' + membership)
      .set('Authorization', tokens.Male)
      .expect(403);
    await get('groups/' + groups.Female + '/memberships', 'Female').expect(200);
  });
  it('allows both genders for Both and requires an explicit grant scope', async () => {
    for (const id of Object.values(groups))
      await get('groups/' + id, 'Both').expect(200);
    await request(app.getHttpServer())
      .patch('/api/v1/users/' + ids.MaleUser + '/role')
      .set('Authorization', tokens.Both)
      .send({ role: 'Supervisor' })
      .expect(422);
    expect((await get('me', 'Both').expect(200)).body).toMatchObject({
      supervisor_scope: 'Both',
    });
  });
  it('does not expose retired endpoints even to a full supervisor', async () => {
    for (const path of [
      'audit',
      'join-requests',
      'me/payments',
      'groups/' + groups.Male + '/payments',
      'memberships/' + membership + '/performance',
    ])
      await get(path, 'Both').expect(404);
    for (const path of [
      'join-requests',
      'daily-reports',
      'memberships/' + membership + '/payments',
    ])
      await request(app.getHttpServer())
        .post('/api/v1/' + path)
        .set('Authorization', tokens.Both)
        .send({})
        .expect(404);
  });
});
