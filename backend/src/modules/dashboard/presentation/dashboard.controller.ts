import type { SupervisorScope } from '../../identity/domain/user-role.enum';
import { Controller, Get, Req } from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../../../shared';
import { UserRole } from '../../identity/domain/user-role.enum';
import { DashboardResponseDto } from '../application/get-dashboard/dashboard-response.dto';
import { GetDashboardUseCase } from '../application/get-dashboard/get-dashboard.use-case';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    email: string;
    role: string;
    supervisorScope?: SupervisorScope;
  };
}

/**
 * Dashboard route (TS §13 API implementation mapping —
 * `DashboardController.get`).
 */
@Controller()
export class DashboardController {
  constructor(private readonly getDashboardUseCase: GetDashboardUseCase) {}

  @Roles(UserRole.Supervisor, UserRole.Teacher)
  @Get('me/dashboard')
  async get(@Req() req: AuthenticatedRequest): Promise<DashboardResponseDto> {
    return this.getDashboardUseCase.execute(
      req.user.id,
      req.user.role as UserRole,
      req.user.supervisorScope,
    );
  }
}
