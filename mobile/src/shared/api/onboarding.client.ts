import { apiClient } from './client';

export interface MemorizationRange {
  from: { surah: number; ayah: number };
  to: { surah: number; ayah: number };
}

export interface CompleteOnboardingRequest {
  existing_student: boolean;
  memorization_direction: 'forward' | 'reverse';
  phone_number: string;
  first_name: string;
  last_name: string;
  gender: 'Male' | 'Female';
  birth_date: string;
  occupation: string;
  country_code: string;
  city: string;
  old_coverage: MemorizationRange[];
  program_coverage: MemorizationRange[];
}

export function getOnboardingStatus() {
  return apiClient.get<{ completed: boolean; archived?: boolean }>(
    '/onboarding',
  );
}

export function checkOnboardingPhone(phone_number: string) {
  return apiClient.post<{ valid: boolean }>('/onboarding/check-phone', {
    phone_number,
  });
}

export function completeOnboarding(data: CompleteOnboardingRequest) {
  return apiClient.post<{ role: 'User' | 'Student' }>('/onboarding', data);
}

export function previewMemorization(
  old_coverage: MemorizationRange[],
  program_coverage: MemorizationRange[],
) {
  return apiClient.post<{
    forward: MemorizationRange | null;
    reverse: MemorizationRange | null;
  }>('/onboarding/memorization-preview', { old_coverage, program_coverage });
}
