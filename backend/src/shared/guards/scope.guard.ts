import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import { DataSource } from 'typeorm';
import {
  UserRole,
  type SupervisorScope,
} from '../../modules/identity/domain/user-role.enum';

type Resource = 'group' | 'membership';
const RESOURCE = Symbol('scoped resource');
export const ScopedResource = (resource: Resource) =>
  SetMetadata(RESOURCE, resource);

@Injectable()
export class ScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly db: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user, params } = context.switchToHttp().getRequest<{
      user?: { role: UserRole; supervisorScope?: SupervisorScope };
      params: { id: string };
    }>();
    if (user?.role !== UserRole.Supervisor) return true;
    const scope = user.supervisorScope;
    if (scope === 'Both') return true;
    if (scope !== 'Male' && scope !== 'Female') throw new ForbiddenException();
    const resource = this.reflector.get<Resource>(
      RESOURCE,
      context.getHandler(),
    );
    // Collections and creation apply scope to their repository query or validated DTO.
    if (!resource) return true;
    if (!isUUID(params.id)) throw new ForbiddenException();
    const rows = await this.db.query<{ id: string }[]>(
      resource === 'group'
        ? 'SELECT id FROM groups WHERE id=$1 AND gender=$2'
        : 'SELECT m.id FROM memberships m JOIN groups g ON g.id=m.group_id WHERE m.id=$1 AND g.gender=$2',
      [params.id, scope],
    );
    if (!rows.length) throw new ForbiddenException();
    return true;
  }
}
