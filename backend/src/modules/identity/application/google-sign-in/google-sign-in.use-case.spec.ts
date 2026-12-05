import { ConfigService } from '@nestjs/config';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { AuditEntryTypeOrmEntity } from '../../infrastructure/audit-entry.typeorm-entity';
import type { IUserRepository } from '../../domain/user.repository.interface';
import { User } from '../../domain/user.entity';
import { UserRole } from '../../domain/user-role.enum';
import { GoogleSignInUseCase } from './google-sign-in.use-case';

describe('GoogleSignInUseCase', () => {
  const identity = { verify: jest.fn() };
  const users = { findByFirebaseUid: jest.fn(), create: jest.fn() };
  const audits = { save: jest.fn() };
  const useCase = new GoogleSignInUseCase(
    identity,
    users as unknown as IUserRepository,
    new ConfigService(),
    audits as unknown as Repository<AuditEntryTypeOrmEntity>,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    identity.verify.mockResolvedValue({ uid: 'uid', email: 'test@gmail.com' });
    users.create.mockImplementation((user: User) => Promise.resolve(user));
  });
  it('creates a local User with default timezone on the first verified sign-in', async () => {
    users.findByFirebaseUid.mockResolvedValue(null);
    const result = await useCase.execute({ id_token: 'verified' });
    expect(result).toMatchObject({
      role: 'User',
      email: 'test@gmail.com',
      timezone: 'Africa/Tunis',
      full_name: null,
      gender: null,
    });
    expect(result).not.toHaveProperty('firebaseUid');
    expect(audits.save).toHaveBeenCalled();
  });
  it('preserves the local role and identity on subsequent sign-ins', async () => {
    const user = new User({
      firebaseUid: 'uid',
      email: 'test@gmail.com',
      role: UserRole.Teacher,
      timezone: 'UTC',
    });
    users.findByFirebaseUid.mockResolvedValue(user);
    expect(
      await useCase.execute({ id_token: 'verified', timezone: 'Africa/Tunis' }),
    ).toMatchObject({ id: user.id, role: 'Teacher', timezone: 'UTC' });
    expect(users.create).not.toHaveBeenCalled();
  });
  it('does not create accounts for an invalid token', async () => {
    identity.verify.mockRejectedValue(new UnauthorizedException());
    await expect(
      useCase.execute({ id_token: 'invalid' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(users.create).not.toHaveBeenCalled();
  });
  it('does not link another identity by email', async () => {
    users.findByFirebaseUid.mockResolvedValue(null);
    users.create.mockRejectedValue({ code: '23505' });
    await expect(
      useCase.execute({ id_token: 'verified' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
  it('resolves parallel first sign-ins to the same local user', async () => {
    const existing = new User({
      firebaseUid: 'uid',
      email: 'test@gmail.com',
      timezone: 'UTC',
    });
    users.findByFirebaseUid
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    users.create.mockRejectedValue({ code: '23505' });
    expect(await useCase.execute({ id_token: 'verified' })).toMatchObject({
      id: existing.id,
    });
  });
});
