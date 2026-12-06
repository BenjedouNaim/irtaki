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

interface AuthenticatedRequest extends Request {
  user: { id: string };
}
import { UserRole } from '../../identity/domain/user-role.enum';
import { OnboardingUseCase } from '../application/onboarding/onboarding.use-case';
import {
  CheckOnboardingPhoneDto,
  CompleteOnboardingDto,
  PreviewMemorizationDto,
} from '../application/onboarding/onboarding.dto';

@Controller('onboarding')
@Roles(UserRole.User)
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingUseCase) {}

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
