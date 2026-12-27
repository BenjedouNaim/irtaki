import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  GROUP_REPOSITORY,
  GroupListRow,
} from '../../domain/group.repository.interface';
import type { IGroupRepository } from '../../domain/group.repository.interface';
import { GroupListItemDto } from '../list-groups/group-list-item.dto';
import { SetLifecycleResponseDto } from '../set-lifecycle/set-lifecycle-response.dto';

@Injectable()
export class ArchiveGroupUseCase {
  constructor(
    @Inject(GROUP_REPOSITORY)
    private readonly groupRepository: IGroupRepository,
  ) {}

  async execute(
    _actorId: string,
    groupId: string,
  ): Promise<SetLifecycleResponseDto> {
    // 1. Check if group exists (Supervisor gets 404 on missing group, matching ReassignStaffUseCase)
    const existing = await this.groupRepository.findByIdForDetail(groupId);
    if (!existing) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'GROUP_NOT_FOUND',
        message: 'الحلقة غير موجودة',
      });
    }

    // 2. BR-42 no-op: if already Archived, return current state unchanged (no DB write, no event emitted)
    if (existing.lifecycle_state === 'Archived') {
      return {
        data: this.mapToDto(existing),
      };
    }

    const archivedAt = new Date();
    const outcome = await this.groupRepository.archive(groupId, archivedAt);

    if (!outcome.group) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'GROUP_NOT_FOUND',
        message: 'الحلقة غير موجودة',
      });
    }

    return {
      data: this.mapToDto(outcome.group),
    };
  }

  private mapToDto(row: GroupListRow): GroupListItemDto {
    return {
      id: row.id,
      name: row.name,
      gender: row.gender,
      recitation_day: row.recitation_day,
      lifecycle_state: row.lifecycle_state,
      teacher: {
        id: row.teacher.id,
        full_name: row.teacher.full_name,
      },
    };
  }
}
