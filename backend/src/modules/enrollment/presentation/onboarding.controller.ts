import type { SupervisorScope } from '../../identity/domain/user-role.enum';
import { IsBoolean, IsUUID, IsOptional } from 'class-validator';
import { Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles, RateLimitGuard } from '../../../shared';
import type { Request } from 'express';

import { UserRole } from '../../identity/domain/user-role.enum';
import { OnboardingUseCase } from '../application/onboarding/onboarding.use-case';
import {
  CheckOnboardingPhoneDto,
  CompleteOnboardingDto,
  PreviewMemorizationDto,
} from '../application/onboarding/onboarding.dto';

interface AuthenticatedRequest extends Request {
  user: { id: string; supervisorScope: SupervisorScope };
}

class ArchiveDto {
  @IsUUID() membership_id!: string;
  @IsUUID() group_id!: string;
  @IsBoolean() archived!: boolean;
}
class PlacementDto {
  @IsUUID() group_id!: string;
  @IsOptional() @IsUUID() from_group_id?: string;
}

@Controller('onboarding')
@Roles(UserRole.User)
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingUseCase) {}

  @Roles(UserRole.Supervisor)
  @Patch(':id/archive')
  archive(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ArchiveDto,
  ) {
    return this.onboarding.archive(
      req.user.id,
      id,
      req.user.supervisorScope,
      dto,
    );
  }
  @Roles(UserRole.Supervisor)
  @Get(':id')
  review(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.onboarding.review(id, req.user.supervisorScope);
  }
  @Roles(UserRole.Supervisor)
  @Patch(':id/group')
  place(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PlacementDto,
  ) {
    return this.onboarding.place(
      id,
      req.user.supervisorScope,
      dto.group_id,
      dto.from_group_id ?? null,
    );
  }
  @Get()
  status(@Req() req: AuthenticatedRequest) {
    return this.onboarding.status(req.user.id);
  }

  @Post('check-phone')
  @UseGuards(RateLimitGuard)
  @HttpCode(HttpStatus.OK)
  checkPhone(@Body() dto: CheckOnboardingPhoneDto) {
    return this.onboarding.checkPhone(dto.phone_number);
  }

  @Roles(UserRole.User, UserRole.Student, UserRole.Supervisor)
  @Post('memorization-preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: PreviewMemorizationDto) {
    return this.onboarding.preview(dto);
  }

  @Post()
  @UseGuards(RateLimitGuard)
  @HttpCode(HttpStatus.OK)
  complete(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CompleteOnboardingDto,
  ) {
    return this.onboarding.complete(req.user.id, dto);
  }
}
