import { UserRole } from '../../modules/identity/domain/user-role.enum';
import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  FIREBASE_IDENTITY,
  type IFirebaseIdentity,
} from '../../modules/identity/domain/firebase-identity.interface';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../modules/identity/domain/user.repository.interface';

interface AuthenticatedRequest extends Request {
  user?: { id: string; email: string; role: string; supervisorScope?: string };
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(FIREBASE_IDENTITY) private readonly identity: IFirebaseIdentity,
    @Inject(USER_REPOSITORY) private readonly users: IUserRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const match = /^Bearer ([^\s]+)$/.exec(request.headers.authorization || '');
    if (!match) throw this.unauthorized();
    const identity = await this.identity.verify(match[1]);
    const user = await this.users.findByFirebaseUid(identity.uid);
    if (!user) throw this.unauthorized();
    if (user.role === UserRole.Supervisor && !user.supervisorScope)
      throw new ForbiddenException();
    const requested = request.headers['x-active-role'];
    if (
      requested !== undefined &&
      (requested !== UserRole.Supervisor || !user.supervisorScope)
    )
      throw new ForbiddenException();
    const role =
      requested === UserRole.Supervisor ? UserRole.Supervisor : user.role;
    request.user = {
      id: user.id,
      email: user.email,
      role,
      ...(role === UserRole.Supervisor &&
        user.supervisorScope && { supervisorScope: user.supervisorScope }),
    };
    return true;
  }

  private unauthorized(): UnauthorizedException {
    return new UnauthorizedException({
      statusCode: 401,
      error: 'TOKEN_EXPIRED',
      message: 'انتهت صلاحية الجلسة أو الرمز غير صالح',
    });
  }
}
