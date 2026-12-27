import type { SupervisorScope } from '../../../identity/domain/user-role.enum';
import {
  Inject,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  GROUP_REPOSITORY,
  GroupListRow,
} from '../../domain/group.repository.interface';
import type { IGroupRepository } from '../../domain/group.repository.interface';
import { USER_REPOSITORY } from '../../../identity/domain/user.repository.interface';
import type { IUserRepository } from '../../../identity/domain/user.repository.interface';
import { UserRole } from '../../../identity/domain/user-role.enum';
import { GroupListItemDto } from '../list-groups/group-list-item.dto';
import { ReassignStaffDto } from './reassign-staff.dto';
import { ReassignStaffResponseDto } from './reassign-staff-response.dto';

@Injectable()
export class ReassignStaffUseCase {
  constructor(
    @Inject(GROUP_REPOSITORY)
    private readonly groupRepository: IGroupRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(
    actorId: string,
    groupId: string,
    dto: ReassignStaffDto,
    scope?: SupervisorScope,
  ): Promise<ReassignStaffResponseDto> {
    // 1. Check if group exists
    const existing = await this.groupRepository.findByIdForDetail(groupId);
    if (!existing) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'GROUP_NOT_FOUND',
        message: 'الحلقة غير موجودة',
      });
    }

    // 2. Validate that at least one field is provided
    if (!dto.teacher_id) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        error: 'VALIDATION_ERROR',
        message: 'بيانات غير صالحة',
        details: [
          {
            field: 'staff',
            rule: 'VR-24',
            message: 'يجب تحديد المعلم',
          },
        ],
      });
    }

    const teacher = await this.userRepository.findById(dto.teacher_id);
    if (scope && scope !== 'Both' && teacher?.gender !== scope)
      throw new ForbiddenException();
    const details: Array<{ field: string; rule: string; message: string }> = [];

    if (!teacher || teacher.role !== UserRole.Teacher) {
      details.push({
        field: 'teacher_id',
        rule: 'VR-24',
        message: 'المستخدم المحدد ليس معلماً مؤهلاً',
      });
    }

    if (details.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        error: 'VALIDATION_ERROR',
        message: 'بيانات غير صالحة',
        details,
      });
    }

    if (dto.teacher_id === existing.teacher.id) {
      return {
        data: this.mapToDto(existing),
      };
    }

    const updateFields = { teacherId: dto.teacher_id };
    const updated = await this.groupRepository.updateStaff(
      groupId,
      updateFields,
    );
    if (!updated) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'GROUP_NOT_FOUND',
        message: 'الحلقة غير موجودة',
      });
    }

    // 7. Return updated group DTO
    return {
      data: this.mapToDto(updated),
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
