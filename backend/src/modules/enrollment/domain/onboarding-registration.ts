import {
  getCountries,
  parsePhoneNumberFromString,
} from 'libphonenumber-js/max';
import {
  AyahRange,
  type AyahCoordinates,
} from '../../progress/domain/ayah-range';
import { SurahOrdinalInfo } from '../../progress/domain/ayah-position';
import { CoverageSet } from '../../progress/domain/coverage-set';

export interface OnboardingProfile {
  existing_student: boolean;
  memorization_direction: 'forward' | 'reverse';
  first_name: string;
  last_name: string;
  gender: 'Male' | 'Female';
  birth_date: string;
  phone_number: string;
  occupation: string;
  country_code: string;
  city: string;
  old_coverage: readonly { from: AyahCoordinates; to: AyahCoordinates }[];
  program_coverage: readonly { from: AyahCoordinates; to: AyahCoordinates }[];
}

export class OnboardingValidationError extends Error {}

export function canonicalPhone(value: string): string {
  const phone = parsePhoneNumberFromString(value);
  if (!phone?.isValid() || phone.number !== value) {
    throw new OnboardingValidationError('رقم الهاتف غير صالح');
  }
  return phone.number;
}

/** Registration is independent of a join request. Its two baseline sets are
 * canonical, inclusive, disjoint across categories and may both be empty. */
export class OnboardingRegistration {
  private constructor(
    public readonly profile: OnboardingProfile,
    public readonly oldCoverage: CoverageSet,
    public readonly programCoverage: CoverageSet,
  ) {}

  static create(
    input: OnboardingProfile,
    surahs: readonly SurahOrdinalInfo[],
    now = new Date(),
  ): OnboardingRegistration {
    if (!['forward', 'reverse'].includes(input.memorization_direction)) {
      throw new OnboardingValidationError('يرجى تحديد اتجاه الحفظ');
    }
    const profile = {
      ...input,
      first_name: input.first_name.trim(),
      last_name: input.last_name.trim(),
      occupation: input.occupation.trim(),
      city: input.city.trim(),
      phone_number: canonicalPhone(input.phone_number),
    };
    if (
      ![
        profile.first_name,
        profile.last_name,
        profile.occupation,
        profile.city,
      ].every(Boolean)
    ) {
      throw new OnboardingValidationError('يرجى استكمال المعلومات الشخصية');
    }
    const birth = new Date(`${profile.birth_date}T00:00:00Z`);
    if (
      profile.birth_date.startsWith('0000') ||
      Number.isNaN(birth.getTime()) ||
      birth.toISOString().slice(0, 10) !== profile.birth_date ||
      profile.birth_date > now.toISOString().slice(0, 10)
    ) {
      throw new OnboardingValidationError('تاريخ الميلاد غير صالح');
    }
    if (!getCountries().some((country) => country === profile.country_code)) {
      throw new OnboardingValidationError('الدولة غير صالحة');
    }
    const toSet = (ranges: OnboardingProfile['old_coverage']) =>
      CoverageSet.fromRanges(
        ranges.map((r) => AyahRange.fromSurahAyah(r.from, r.to, surahs)),
      );
    const oldCoverage = toSet(profile.old_coverage);
    const programCoverage = toSet(profile.program_coverage);
    if (
      (!profile.existing_student && !programCoverage.isEmpty) ||
      oldCoverage.intervals.some((old) =>
        programCoverage.intervals.some(
          (current) =>
            old.startOrdinal <= current.endOrdinal &&
            current.startOrdinal <= old.endOrdinal,
        ),
      )
    ) {
      throw new OnboardingValidationError(
        'لا يمكن أن تتداخل آيات المحفوظ القديم مع المحفوظ في البرنامج',
      );
    }
    return new OnboardingRegistration(profile, oldCoverage, programCoverage);
  }

  get fullName(): string {
    return `${this.profile.first_name} ${this.profile.last_name}`;
  }
}
