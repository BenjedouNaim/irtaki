import type { SupervisorScope } from '../../../identity/domain/user-role.enum';
import { Inject, Injectable, ForbiddenException } from '@nestjs/common';
import {
  GROUP_REPOSITORY,
  type IGroupRepository,
} from '../../../groups/domain/group.repository.interface';
import { UserRole } from '../../../identity/domain/user-role.enum';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../../identity/domain/user.repository.interface';
import { TeacherMonitoringUseCase } from '../../../progress/application/teacher-monitoring.use-case';
import { DashboardResponseDto } from './dashboard-response.dto';
@Injectable()
export class GetDashboardUseCase {
  constructor(
    @Inject(GROUP_REPOSITORY) private readonly groups: IGroupRepository,
    @Inject(USER_REPOSITORY) private readonly users: IUserRepository,
    private readonly monitoring: TeacherMonitoringUseCase,
  ) {}
  async execute(
    userId: string,
    role: UserRole,
    scope?: SupervisorScope,
  ): Promise<DashboardResponseDto> {
    if (role === UserRole.Teacher)
      return { data: await this.monitoring.home(userId, new Date()) };
    if (role !== UserRole.Supervisor) throw new ForbiddenException();
    const [group_count, counts] = await Promise.all([
      this.groups.countAll(scope),
      this.users.countByRole(scope),
    ]);
    return {
      data: {
        group_count,
        staff_count: counts[UserRole.Teacher] ?? 0,
        student_count: counts[UserRole.Student] ?? 0,
      },
    };
  }
}
