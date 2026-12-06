import {
  OnboardingRegistration,
  OnboardingProfile,
  OnboardingValidationError,
} from './onboarding-registration';
import { InvalidCoverageIntervalError } from '../../progress/domain/coverage.errors';
const surahs = [
  { number: 1, ayahCount: 7, ordinalOffset: 0 },
  { number: 2, ayahCount: 20, ordinalOffset: 7 },
];
const range = (start: number, end: number) => ({
  from: { surah: 2, ayah: start },
  to: { surah: 2, ayah: end },
});
const profile: OnboardingProfile = {
  existing_student: true,
  memorization_direction: 'forward',
  first_name: ' محمد ',
  last_name: 'التونسي',
  gender: 'Male',
  birth_date: '2000-01-01',
  phone_number: '+21620123456',
  occupation: 'طالب',
  country_code: 'TN',
  city: 'تونس',
  old_coverage: [],
  program_coverage: [],
};
describe('OnboardingRegistration', () => {
  it('allows empty categories and normalizes names', () => {
    const registration = OnboardingRegistration.create(profile, surahs);
    expect(registration.fullName).toBe('محمد التونسي');
    expect(registration.oldCoverage.isEmpty).toBe(true);
    expect(registration.programCoverage.isEmpty).toBe(true);
  });
  it('merges internal overlapping ranges while allowing adjacent categories', () => {
    const registration = OnboardingRegistration.create(
      {
        ...profile,
        old_coverage: [range(1, 5), range(4, 6)],
        program_coverage: [range(7, 10)],
      },
      surahs,
    );
    expect(registration.oldCoverage.intervals).toHaveLength(1);
    expect(registration.oldCoverage.coveredAyahCount).toBe(6);
  });
  it('rejects overlaps, inverted or out-of-bounds Quran positions', () => {
    expect(() =>
      OnboardingRegistration.create(
        {
          ...profile,
          old_coverage: [range(1, 5)],
          program_coverage: [range(5, 8)],
        },
        surahs,
      ),
    ).toThrow(OnboardingValidationError);
    expect(() =>
      OnboardingRegistration.create(
        { ...profile, old_coverage: [range(21, 22)] },
        surahs,
      ),
    ).toThrow(InvalidCoverageIntervalError);
    expect(() =>
      OnboardingRegistration.create(
        { ...profile, old_coverage: [range(5, 1)] },
        surahs,
      ),
    ).toThrow(InvalidCoverageIntervalError);
  });
  it('rejects program coverage from a new registrant', () => {
    expect(() =>
      OnboardingRegistration.create(
        {
          ...profile,
          existing_student: false,
          program_coverage: [range(1, 1)],
        },
        surahs,
      ),
    ).toThrow(OnboardingValidationError);
  });
  it.each([
    { birth_date: '2000-02-31' },
    { birth_date: '9999-01-01' },
    { country_code: 'ZZ' },
    { first_name: '   ' },
    { phone_number: '+216123' },
  ])('rejects invalid personal data', (change) => {
    expect(() =>
      OnboardingRegistration.create({ ...profile, ...change }, surahs),
    ).toThrow(OnboardingValidationError);
  });
});
