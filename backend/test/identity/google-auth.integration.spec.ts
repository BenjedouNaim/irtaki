import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { MeResponseDto } from '../../src/modules/identity/application/me/me-response.dto';
import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import { AppModule } from '../../src/app.module';
import { fixtureToken } from '../shared/firebase-fixtures';
import { stopScheduledJobs } from '../shared/scheduled-jobs';

describe('Google-only Firebase authentication', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  const domain = '@google-auth-test.com';
  const email = () => `${uuidv7()}${domain}`;
  const signIn = (token: string) =>
    request(app.getHttpServer())
      .post('/api/v1/auth/google')
      .send({ id_token: token });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
    stopScheduledJobs(app);
    db = app.get(DataSource);
  });

  afterAll(async () => {
    if (db?.isInitialized) {
      await db.query(
        'DELETE FROM audit_entries WHERE actor_id IN (SELECT id FROM users WHERE email LIKE $1)',
        [`%${domain}`],
      );
      await db.query('DELETE FROM users WHERE email LIKE $1', [`%${domain}`]);
    }
    await app?.close();
  });

  it('creates exactly one local user for concurrent verified sign-ins and preserves the application ID and role', async () => {
    const address = email();
    const token = fixtureToken(address);
    const [first, second] = await Promise.all([signIn(token), signIn(token)]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body).toEqual(second.body);
    expect(first.body).toMatchObject({
      role: 'User',
      email: address,
      full_name: null,
      gender: null,
    });
    expect(first.body).not.toHaveProperty('access_token');
    expect(first.body).not.toHaveProperty('firebase_uid');
    const profile = first.body as MeResponseDto;
    await db.query("UPDATE users SET role = 'Teacher' WHERE id = $1", [
      profile.id,
    ]);
    const me = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(me.body).toMatchObject({ id: profile.id, role: 'Teacher' });
    const repeat = await signIn(fixtureToken(address)).expect(200);
    expect(repeat.body).toMatchObject({ id: profile.id, role: 'Teacher' });
  });

  it('rejects unverified tokens, identity collisions, and client-selected roles', async () => {
    await signIn('unknown-token').expect(401);
    const address = email();
    await signIn(fixtureToken(address)).expect(200);
    await signIn(fixtureToken(address, uuidv7())).expect(409);
    const injected = email();
    await request(app.getHttpServer())
      .post('/api/v1/auth/google')
      .send({ id_token: fixtureToken(injected), role: 'Supervisor' })
      .expect(422);
    const rows = await db.query<{ id: string }[]>(
      'SELECT id FROM users WHERE email = $1',
      [injected],
    );
    expect(rows).toHaveLength(0);
  });

  it('requires a provisioned local identity for protected routes', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${fixtureToken(email())}`)
      .expect(401);
  });

  it.each([
    'register',
    'login',
    'refresh',
    'logout',
    'password-reset/request',
    'password-reset/confirm',
  ])('does not serve the old /auth/%s endpoint', async (path) => {
    // A valid local principal reaches the router; the old route itself is absent.
    const token = fixtureToken(email());
    await signIn(token).expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/auth/${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(404);
  });
});
