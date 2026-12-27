import { ScopedResource } from '../../../shared/guards/scope.guard';
import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../../../shared';
import { UserRole } from '../../identity/domain/user-role.enum';
import { MembershipProgressScopeGuard } from './guards/membership-progress-scope.guard';
import { GetMembershipProgressUseCase } from '../application/get-membership-progress/get-membership-progress.use-case';
import { GetMembershipProgressResponseDto } from '../application/get-membership-progress/get-membership-progress-response.dto';
import { GetOwnProgressUseCase } from '../application/get-own-progress/get-own-progress.use-case';
import { GetOwnProgressResponseDto } from '../application/get-own-progress/get-own-progress-response.dto';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    email: string;
    role: string;
  };
}

/**
 * Progress routes (TS §13 API implementation mapping — `ProgressController`).
 */
@Controller()
export class ProgressController {
  constructor(
    private readonly getOwnProgressUseCase: GetOwnProgressUseCase,
    private readonly getMembershipProgressUseCase: GetMembershipProgressUseCase,
  ) {}

  @Roles(UserRole.Student)
  @Get('me/progress')
  async mine(
    @Req() req: AuthenticatedRequest,
  ): Promise<GetOwnProgressResponseDto> {
    return this.getOwnProgressUseCase.execute(req.user.id);
  }

  @Roles(UserRole.Supervisor, UserRole.Teacher)
  @UseGuards(MembershipProgressScopeGuard)
  @ScopedResource('membership')
  @Get('memberships/:id/progress')
  async forMembership(
    @Param('id') id: string,
  ): Promise<GetMembershipProgressResponseDto> {
    return this.getMembershipProgressUseCase.execute(id);
  }
}
