import {
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  SURAH_REPOSITORY,
  type ISurahRepository,
} from '../../../progress/domain/surah.repository.interface';
import {
  HIZB_BOUNDARY_REPOSITORY,
  type IHizbBoundaryRepository,
} from '../../../progress/domain/hizb-boundary.repository.interface';
import { AyahRange } from '../../../progress/domain/ayah-range';
import { InvalidCoverageIntervalError } from '../../../progress/domain/coverage.errors';
import {
  canonicalPhone,
  OnboardingRegistration,
  OnboardingValidationError,
} from '../../domain/onboarding-registration';
import { OnboardingRepository } from '../../infrastructure/onboarding.repository';
import {
  CompleteOnboardingDto,
  CompleteOnboardingResponseDto,
} from './onboarding.dto';

@Injectable()
export class OnboardingUseCase {
  constructor(
    private readonly registrations: OnboardingRepository,
    @Inject(SURAH_REPOSITORY) private readonly surahs: ISurahRepository,
    @Inject(HIZB_BOUNDARY_REPOSITORY)
    private readonly hizbs: IHizbBoundaryRepository,
  ) {}

  async status(userId: string) {
    return { completed: await this.registrations.isCompleted(userId) };
  }

  async checkPhone(phone: string) {
    try {
      await this.registrations.checkPhone(canonicalPhone(phone));
    } catch (error) {
      if (error instanceof OnboardingValidationError)
        throw this.validation(error.message);
      throw error;
    }
    return { valid: true };
  }

  async complete(
    userId: string,
    dto: CompleteOnboardingDto,
  ): Promise<CompleteOnboardingResponseDto> {
    const [surahs, hizbs] = await Promise.all([
      this.surahs.findAll(),
      this.hizbs.findAll(),
    ]);
    let registration: OnboardingRegistration;
    try {
      registration = OnboardingRegistration.create(dto, surahs);
    } catch (error) {
      if (error instanceof OnboardingValidationError)
        throw this.validation(error.message);
      if (error instanceof InvalidCoverageIntervalError)
        throw this.validation('نطاق الآيات غير صالح');
      throw error;
    }
    const ranges = hizbs.map((h) =>
      AyahRange.fromOrdinals(h.startOrdinal, h.endOrdinal, surahs),
    );
    return {
      role: await this.registrations.complete(userId, registration, ranges),
    };
  }

  private validation(message: string) {
    return new UnprocessableEntityException({
      error: 'VALIDATION_ERROR',
      message,
    });
  }
}
