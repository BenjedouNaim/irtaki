import { Module } from '@nestjs/common';
import { MembershipsModule } from '../memberships/memberships.module';
import { ProgressModule } from '../progress/progress.module';
import { OnboardingController } from './presentation/onboarding.controller';
import { OnboardingUseCase } from './application/onboarding/onboarding.use-case';
import { OnboardingRepository } from './infrastructure/onboarding.repository';
@Module({
  imports: [MembershipsModule, ProgressModule],
  controllers: [OnboardingController],
  providers: [OnboardingRepository, OnboardingUseCase],
})
export class EnrollmentModule {}
