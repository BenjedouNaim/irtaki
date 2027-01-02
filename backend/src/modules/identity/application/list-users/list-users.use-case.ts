import type { SupervisorScope } from '../../domain/user-role.enum';
import { Inject, Injectable } from '@nestjs/common';
import {
  clampLimit,
  encodeCursor,
} from '../../../../shared/pagination/cursor.util';
import type {
  IUserRepository,
  UsersCursor,
} from '../../domain/user.repository.interface';
import { USER_REPOSITORY } from '../../domain/user.repository.interface';
import { ListUsersQueryDto } from './list-users-query.dto';
import { ListUsersResponseDto } from './user-list-item.dto';
import { parseUsersCursor } from './users-cursor';

/** Directory and teacher picker share a scope-filtered, cursor-paginated query. */
@Injectable()
export class ListUsersUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(
    query: ListUsersQueryDto,
    gender?: SupervisorScope,
  ): Promise<ListUsersResponseDto> {
    const limit = clampLimit(query.limit, { default: 20, min: 1, max: 100 });
    const cursor = parseUsersCursor(query.cursor);

    const { rows, hasMore } = await this.userRepository.findPageByRole({
      gender,
      view: query.view,
      search: query.search?.trim(),
      filterGender: query.gender,
      role: query.role ?? null,
      limit,
      cursor,
    });

    const last = rows[rows.length - 1];
    const next_cursor =
      hasMore && last
        ? encodeCursor<UsersCursor['sortKey']>({
            id: last.id,
            sortKey: { createdAt: last.createdAt },
          })
        : null;

    return {
      data: rows.map((u) => ({
        id: u.id,
        email: u.email,
        full_name: u.fullName,
        role: u.role,
        ...(query.view && {
          gender: u.gender,
          onboarded: u.onboarded,
          group: u.group,
          ...(u.archived_on && { archived_on: u.archived_on }),
        }),
        ...(u.supervisorScope && { supervisor_scope: u.supervisorScope }),
      })),
      pagination: { next_cursor, has_more: hasMore },
    };
  }
}
