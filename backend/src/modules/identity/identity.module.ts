import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { USER_REPOSITORY } from './domain/user.repository.interface';
import { FIREBASE_IDENTITY } from './domain/firebase-identity.interface';
import { UserTypeOrmEntity } from './infrastructure/user.typeorm-entity';
import { AuditEntryTypeOrmEntity } from './infrastructure/audit-entry.typeorm-entity';
import { UserRepository } from './infrastructure/user.repository';
import { FirebaseIdentity } from './infrastructure/firebase-identity';
import { GoogleSignInUseCase } from './application/google-sign-in/google-sign-in.use-case';
import { GetMeUseCase } from './application/me/get-me.use-case';
import { UpdateProfileUseCase } from './application/me/update-profile.use-case';
import { ListUsersUseCase } from './application/list-users/list-users.use-case';
import { PromoteRoleUseCase } from './application/promote-role/promote-role.use-case';
import { AuthController } from './presentation/auth.controller';
import { MeController } from './presentation/me.controller';
import { UsersController } from './presentation/users.controller';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([UserTypeOrmEntity, AuditEntryTypeOrmEntity]),
  ],
  controllers: [AuthController, MeController, UsersController],
  providers: [
    { provide: USER_REPOSITORY, useClass: UserRepository },
    { provide: FIREBASE_IDENTITY, useClass: FirebaseIdentity },
    GoogleSignInUseCase,
    GetMeUseCase,
    UpdateProfileUseCase,
    ListUsersUseCase,
    PromoteRoleUseCase,
  ],
  exports: [
    USER_REPOSITORY,
    FIREBASE_IDENTITY,
    GetMeUseCase,
    UpdateProfileUseCase,
    ListUsersUseCase,
    PromoteRoleUseCase,
  ],
})
export class IdentityModule {}
