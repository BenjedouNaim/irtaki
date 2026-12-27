import type { SupervisorScope } from '../../../identity/domain/user-role.enum';
import {
  ConflictException,
  Inject,
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { uuidv7 } from 'uuidv7';
import {
  GROUP_REPOSITORY,
  GroupListRow,
} from '../../domain/group.repository.interface';
import type { IGroupRepository } from '../../domain/group.repository.interface';
import { USER_REPOSITORY } from '../../../identity/domain/user.repository.interface';
import type { IUserRepository } from '../../../identity/domain/user.repository.interface';

import { UserRole } from '../../../identity/domain/user-role.enum';
import { CreateGroupDto } from './create-group.dto';
import { CreateGroupResponseDto } from './create-group-response.dto';

@Injectable()
export class CreateGroupUseCase {
  constructor(
    @Inject(GROUP_REPOSITORY)
    private readonly groupRepository: IGroupRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(
    actorId: string,
    dto: CreateGroupDto,
    scope?: SupervisorScope,
  ): Promise<CreateGroupResponseDto> {
    const teacher = await this.userRepository.findById(dto.teacher_id);
    if (
      scope &&
      scope !== 'Both' &&
      (teacher?.gender !== scope || dto.gender !== scope)
    )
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

    const normalizedName = dto.name.trim();

    // 2. Fast-path duplicate check
    const existing = await this.groupRepository.findByName(normalizedName);
    if (existing) {
      throw new ConflictException({
        statusCode: 409,
        error: 'GROUP_NAME_TAKEN',
        message: 'اسم الحلقة مستخدم بالفعل',
      });
    }

    const groupId = uuidv7();
    let newGroup: GroupListRow;

    try {
      newGroup = await this.groupRepository.create({
        id: groupId,
        name: normalizedName,
        gender: dto.gender,
        recitationDay: dto.recitation_day,
        lifecycleState: 'Active',
        teacherId: dto.teacher_id,
        createdBy: actorId,
      });
    } catch (err: unknown) {
      const errorObj = err as {
        code?: string;
        driverError?: { code?: string };
        detail?: string;
      };
      if (
        errorObj?.code === '23505' ||
        errorObj?.driverError?.code === '23505' ||
        (typeof errorObj?.detail === 'string' &&
          errorObj.detail.includes('already exists'))
      ) {
        throw new ConflictException({
          statusCode: 409,
          error: 'GROUP_NAME_TAKEN',
          message: 'اسم الحلقة مستخدم بالفعل',
        });
      }
      throw err;
    }

    // 5. Return created group DTO
    return {
      data: {
        id: newGroup.id,
        name: newGroup.name,
        gender: newGroup.gender,
        recitation_day: newGroup.recitation_day,
        lifecycle_state: newGroup.lifecycle_state,
        teacher: newGroup.teacher,
      },
    };
  }
}
