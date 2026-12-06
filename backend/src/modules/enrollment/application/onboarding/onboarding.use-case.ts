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
  PreviewMemorizationDto,
} from './onboarding.dto';

import {
  suggestMemorization,
  type OrdinalRange,
} from '../../../progress/domain/student-activity-plan';
import { AyahPosition } from '../../../progress/domain/ayah-position';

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
        throw this.validation('مقطع الآيات غير صالح');
      throw error;
    }
    const ranges = hizbs.map((h) =>
      AyahRange.fromOrdinals(h.startOrdinal, h.endOrdinal, surahs),
    );
    return {
      role: await this.registrations.complete(userId, registration, ranges),
    };
  }

  async preview(dto: PreviewMemorizationDto) {
    const surahs = await this.surahs.findAll();
    try {
      const ranges = (
        input: PreviewMemorizationDto['old_coverage'],
      ): OrdinalRange[] =>
        input.map((r) => {
          const range = AyahRange.fromSurahAyah(r.from, r.to, surahs);
          return [range.startOrdinal, range.endOrdinal];
        });
      const old = ranges(dto.old_coverage),
        program = ranges(dto.program_coverage);
      if (old.some((o) => program.some((p) => o[0] <= p[1] && p[0] <= o[1])))
        throw this.validation('يتداخل المقطع مع المحفوظ القديم');
      const position = (ordinal: number) => {
        const p = AyahPosition.fromOrdinal(ordinal, surahs);
        return { surah: p.surah, ayah: p.ayah };
      };
      const preview = (direction: 'forward' | 'reverse') => {
        const result = suggestMemorization(old, program, [], surahs, direction);
        return result
          ? { from: position(result.start), to: position(result.end) }
          : null;
      };
      return { forward: preview('forward'), reverse: preview('reverse') };
    } catch (error) {
      if (error instanceof InvalidCoverageIntervalError)
        throw this.validation('مقطع الآيات غير صالح');
      throw error;
    }
  }

  private validation(message: string) {
    return new UnprocessableEntityException({
      error: 'VALIDATION_ERROR',
      message,
    });
  }
}
