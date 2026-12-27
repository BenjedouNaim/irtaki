import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
import { MeResponseDto } from '../me/me-response.dto';
import { GoogleSignInDto } from './google-sign-in.dto';

@Injectable()
export class GoogleSignInUseCase {
  constructor(
    @Inject(FIREBASE_IDENTITY) private readonly identity: IFirebaseIdentity,
    @Inject(USER_REPOSITORY) private readonly users: IUserRepository,
    private readonly config: ConfigService,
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
    return {
      id: user.id,
      role: user.role,
      ...(user.supervisorScope && { supervisor_scope: user.supervisorScope }),
      email: user.email,
      full_name: user.fullName,
      gender: user.gender,
      timezone: user.timezone,
    };
  }
}
