import { INestApplication, UnauthorizedException } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { randomUUID } from 'node:crypto';
import type { VerifiedIdentity } from '../../src/modules/identity/domain/firebase-identity.interface';
import type { MeResponseDto } from '../../src/modules/identity/application/me/me-response.dto';

const tokens = new Map<string, VerifiedIdentity>();

export function fixtureToken(
  email: string,
  uid = `fixture:${email.toLowerCase().trim()}`,
): string {
  const token = randomUUID();
  tokens.set(token, { uid, email });
  return token;
}

export function verifyFixtureToken(token: string): VerifiedIdentity {
  const identity = tokens.get(token);
  if (!identity)
    throw new UnauthorizedException({
      error: 'TOKEN_EXPIRED',
      message: 'انتهت صلاحية الجلسة أو الرمز غير صالح',
    });
  return identity;
}

export type FixtureSession = MeResponseDto & { access_token: string };

/** Authenticate against the actual application endpoint using a test-only provider identity. */
export async function signInFixture(
  app: INestApplication<App>,
  email: string,
  timezone?: string,
): Promise<{ body: FixtureSession }> {
  const token = fixtureToken(email);
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/google')
    .send({ id_token: token, ...(timezone ? { timezone } : {}) })
    .expect(200);
  return { body: { ...(response.body as MeResponseDto), access_token: token } };
}
