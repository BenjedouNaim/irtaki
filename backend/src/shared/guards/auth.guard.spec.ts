import {
  ForbiddenException,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from './auth.guard';
import type { IFirebaseIdentity } from '../../modules/identity/domain/firebase-identity.interface';
import type { IUserRepository } from '../../modules/identity/domain/user.repository.interface';
import { User } from '../../modules/identity/domain/user.entity';
import { UserRole } from '../../modules/identity/domain/user-role.enum';

describe('AuthGuard (Firebase)', () => {
  const reflector = new Reflector();
  const identity = { verify: jest.fn() } satisfies IFirebaseIdentity;
  const findByFirebaseUid = jest.fn();
  const users = { findByFirebaseUid } as unknown as IUserRepository;
  const guard = new AuthGuard(reflector, identity, users);

  const context = (authorization?: string) => {
    const req = { headers: { authorization }, user: undefined };
    return {
      req,
      ctx: {
        switchToHttp: () => ({ getRequest: () => req }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as unknown as ExecutionContext,
    };
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
  });

  it.each([UserRole.Student, UserRole.Teacher])(
    'selects supervision only with a persisted grant for %s',
    async (role) => {
      identity.verify.mockResolvedValue({ uid: 'uid' });
      const { req, ctx } = context('Bearer verified');
      findByFirebaseUid.mockResolvedValue({
        id: 'id',
        role,
        supervisorScope: 'Male',
      });
      await guard.canActivate(ctx);
      expect(req.user).toMatchObject({ role });
      expect(req.user).not.toHaveProperty('supervisorScope');
      Object.assign(req.headers, { 'x-active-role': 'Supervisor' });
      await guard.canActivate(ctx);
      expect(req.user).toMatchObject({
        role: 'Supervisor',
        supervisorScope: 'Male',
      });
      findByFirebaseUid.mockResolvedValue({ id: 'id', role });
      await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    },
  );
  it('allows explicitly public routes without a token', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    expect(await guard.canActivate(context().ctx)).toBe(true);
    expect(identity.verify).not.toHaveBeenCalled();
  });

  it.each([undefined, '', 'Bearer ', 'Basic abc', 'Bearer token extra'])(
    'rejects missing or malformed authorization %s',
    async (header) => {
      await expect(
        guard.canActivate(context(header).ctx),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    },
  );

  it('rejects invalid tokens', async () => {
    identity.verify.mockRejectedValue(new UnauthorizedException());
    await expect(
      guard.canActivate(context('Bearer invalid').ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(findByFirebaseUid).not.toHaveBeenCalled();
  });

  it('rejects verified identities not registered in Irtaki', async () => {
    identity.verify.mockResolvedValue({
      uid: 'google-uid',
      email: 'user@gmail.com',
    });
    findByFirebaseUid.mockResolvedValue(null);
    await expect(
      guard.canActivate(context('Bearer verified').ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('uses the local user ID and current role, not the provider token claims', async () => {
    identity.verify.mockResolvedValue({
      uid: 'google-uid',
      email: 'user@gmail.com',
      role: 'Supervisor',
    });
    const user = new User({
      firebaseUid: 'google-uid',
      email: 'user@gmail.com',
      role: UserRole.Student,
      timezone: 'Africa/Tunis',
    });
    findByFirebaseUid.mockResolvedValue(user);
    const { req, ctx } = context('Bearer verified');
    expect(await guard.canActivate(ctx)).toBe(true);
    expect(req.user).toEqual({
      id: user.id,
      email: user.email,
      role: 'Student',
    });
  });
});
