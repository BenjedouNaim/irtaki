import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import {
  FIREBASE_IDENTITY,
  type IFirebaseIdentity,
} from '../../domain/firebase-identity.interface';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../domain/user.repository.interface';
import { User } from '../../domain/user.entity';
import { UserRole } from '../../domain/user-role.enum';
import { isValidIanaTimezone } from '../../domain/timezone.util';
import { AuditEntryTypeOrmEntity } from '../../infrastructure/audit-entry.typeorm-entity';
import { MeResponseDto } from '../me/me-response.dto';
import { GoogleSignInDto } from './google-sign-in.dto';

@Injectable()
export class GoogleSignInUseCase {
  constructor(
    @Inject(FIREBASE_IDENTITY) private readonly identity: IFirebaseIdentity,
    @Inject(USER_REPOSITORY) private readonly users: IUserRepository,
    private readonly config: ConfigService,
    @InjectRepository(AuditEntryTypeOrmEntity)
    private readonly audits: Repository<AuditEntryTypeOrmEntity>,
  ) {}

  async execute(dto: GoogleSignInDto): Promise<MeResponseDto> {
    const { uid, email } = await this.identity.verify(dto.id_token);
    let user = await this.users.findByFirebaseUid(uid);
    if (!user) {
      const candidate = new User({
        firebaseUid: uid,
        email,
        role: UserRole.User,
        timezone:
          dto.timezone && isValidIanaTimezone(dto.timezone)
            ? dto.timezone.trim()
            : this.config.get<string>('CENTER_TIMEZONE') || 'Africa/Tunis',
      });
      try {
        user = await this.users.create(candidate);
      } catch (error: unknown) {
        const e = error as { code?: string; driverError?: { code?: string } };
        if (e.code !== '23505' && e.driverError?.code !== '23505') throw error;
        user = await this.users.findByFirebaseUid(uid);
        // Never link by email; only a matching verified Firebase UID is the same account.
        if (!user)
          throw new ConflictException({
            error: 'EMAIL_TAKEN',
            message: 'البريد الإلكتروني مستخدم بالفعل',
          });
      }
    }
    try {
      await this.audits.save({
        id: uuidv7(),
        actorId: user.id,
        action: 'LOGIN',
        targetType: 'User',
        targetId: user.id,
        previousValue: null,
        newValue: { role: user.role, email: user.email },
        occurredAt: new Date(),
      });
    } catch {
      // Audit failure must not block sign-in.
    }
    return {
      id: user.id,
      role: user.role,
      email: user.email,
      full_name: user.fullName,
      gender: user.gender,
      timezone: user.timezone,
    };
  }
}
