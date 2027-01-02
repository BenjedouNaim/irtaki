import type { StudentArchiveChange } from '../../domain/student-archive';
import type { SupervisorScope } from '../../../identity/domain/user-role.enum';
import { CoverageSet } from '../../../progress/domain/coverage-set';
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

  archive(
    actor: string,
    id: string,
    scope: SupervisorScope,
    change: StudentArchiveChange,
  ) {
    return this.registrations.archive(actor, id, scope, change);
  }
  async review(id: string, scope: SupervisorScope) {
    const [row, surahs] = await Promise.all([
      this.registrations.review(id, scope),
      this.surahs.findAll(),
    ]);
    const describe = (raw: string) =>
      parseCoverage(raw).map(([a, b]) => {
        const { start, end } = AyahRange.fromOrdinals(a, b, surahs);
        const label = (pos: AyahPosition) =>
          surahs.find((s) => s.number === pos.surah)?.nameAr + ' ' + pos.ayah;
        return label(start) + ' – ' + label(end);
      });
    return {
      ...row,
      old_coverage: describe(row.old_coverage),
      program_coverage: describe(row.program_coverage),
    };
  }
  async place(
    id: string,
    scope: SupervisorScope,
    group: string,
    from: string | null,
  ) {
    const [surahs, hizbs] = await Promise.all([
      this.surahs.findAll(),
      this.hizbs.findAll(),
    ]);
    return this.registrations.place(
      id,
      scope,
      group,
      from,
      (raw) =>
        CoverageSet.fromRanges(
          parseCoverage(raw).map(([a, b]) =>
            AyahRange.fromOrdinals(a, b, surahs),
          ),
        ),
      hizbs.map((h) =>
        AyahRange.fromOrdinals(h.startOrdinal, h.endOrdinal, surahs),
      ),
    );
  }
  async status(userId: string) {
    return this.registrations.status(userId);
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

function parseCoverage(raw: string): [number, number][] {
  return [...raw.matchAll(/\[(\d+),(\d+)\)/g)].map((m) => [
    Number(m[1]),
    Number(m[2]) - 1,
  ]);
}
