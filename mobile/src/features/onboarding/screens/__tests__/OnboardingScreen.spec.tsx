import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { OnboardingScreen } from '../OnboardingScreen';
import {
  checkOnboardingPhone,
  completeOnboarding,
  previewMemorization,
} from '@/shared/api/onboarding.client';
import { listHizbBoundaries, listSurahs } from '@/shared/api/quran.client';
import { ApiError } from '@/shared/api/types';
import { useAuthStore } from '@/shared/auth';
import { fromOrdinal } from '../../utils/coverageSelection';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/shared/api/onboarding.client', () => ({
  checkOnboardingPhone: jest.fn(),
  completeOnboarding: jest.fn(),
  previewMemorization: jest.fn(),
}));
jest.mock('@/shared/api/quran.client', () => ({
  listSurahs: jest.fn(),
  listHizbBoundaries: jest.fn(),
}));
const surahs = Array.from({ length: 114 }, (_, i) => ({
  number: i + 1,
  name_ar: `سورة ${i + 1}`,
  ayah_count: 10,
  ordinal_offset: i * 10,
}));
const hizbs = Array.from({ length: 60 }, (_, i) => ({
  hizb_number: i + 1,
  start: fromOrdinal(i * 19 + 1, surahs),
  end: fromOrdinal((i + 1) * 19, surahs),
}));
function launch(onRecorded = jest.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <OnboardingScreen onRecorded={onRecorded} />
    </QueryClientProvider>,
  );
  return onRecorded;
}
async function profile(existing: boolean) {
  fireEvent.press(
    screen.getByTestId(existing ? 'existing-student' : 'new-registration'),
  );
  fireEvent.changeText(screen.getByTestId('phone-number'), '20123456');
  fireEvent.press(screen.getByTestId('phone-next'));
  await screen.findByTestId('onboarding-identity');
  fireEvent.changeText(screen.getByTestId('first-name'), 'محمد');
  fireEvent.changeText(screen.getByTestId('last-name'), 'التونسي');
  fireEvent.press(screen.getByTestId('gender-Male'));
  fireEvent.press(screen.getByTestId('birth-date'));
  fireEvent.changeText(screen.getByLabelText('تاريخ الميلاد'), '2000-01-01');
  fireEvent.press(screen.getByText('تأكيد'));
  fireEvent.press(screen.getByTestId('identity-next'));
  fireEvent.changeText(screen.getByTestId('occupation'), 'طالب');
  fireEvent.changeText(screen.getByTestId('city'), 'تونس');
  fireEvent.press(screen.getByTestId('location-next'));
  await screen.findByTestId('dismiss-hint');
  fireEvent.press(screen.getByTestId('dismiss-hint'));
}
describe('OnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.getState().setSession('token', 'User', 'user-1');
    jest.mocked(listSurahs).mockResolvedValue(surahs);
    jest.mocked(listHizbBoundaries).mockResolvedValue(hizbs);
    jest.mocked(checkOnboardingPhone).mockResolvedValue({ valid: true });
    jest.mocked(previewMemorization).mockResolvedValue({
      forward: { from: { surah: 2, ayah: 1 }, to: { surah: 2, ayah: 5 } },
      reverse: { from: { surah: 114, ayah: 1 }, to: { surah: 114, ayah: 6 } },
    });
  });
  it('new registration skips program memorization and records only after final submission', async () => {
    jest.mocked(completeOnboarding).mockResolvedValue({ role: 'User' });
    const recorded = launch();
    await profile(false);
    expect(checkOnboardingPhone).not.toHaveBeenCalled();
    expect(completeOnboarding).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('hizb-1'));
    fireEvent.press(screen.getByTestId('memorization-next'));
    fireEvent.press(await screen.findByTestId('direction-forward'));
    fireEvent.press(screen.getByTestId('direction-next'));
    await waitFor(() => expect(recorded).toHaveBeenCalled());
    expect(completeOnboarding).toHaveBeenCalledWith(
      expect.objectContaining({
        existing_student: false,
        memorization_direction: 'forward',
        phone_number: '+21620123456',
        first_name: 'محمد',
        last_name: 'التونسي',
        gender: 'Male',
        birth_date: '2000-01-01',
        country_code: 'TN',
        old_coverage: [
          { from: { surah: 1, ayah: 1 }, to: { surah: 2, ayah: 9 } },
        ],
        program_coverage: [],
      }),
    );
  });
  it('locks old hizbs in the program step and routes matched students directly', async () => {
    jest.mocked(completeOnboarding).mockResolvedValue({ role: 'Student' });
    launch();
    await profile(true);
    function expectFixedActions() {
      const scroll = within(screen.getByTestId('memorization-scroll'));
      const footer = within(screen.getByTestId('memorization-actions'));
      expect(scroll.getByTestId('hizb-60')).toBeTruthy();
      expect(scroll.queryByTestId('memorization-next')).toBeNull();
      expect(scroll.queryByTestId('open-ayah-range')).toBeNull();
      expect(footer.getByTestId('memorization-next')).toBeEnabled();
      expect(footer.getByTestId('open-ayah-range')).toBeEnabled();
    }
    expectFixedActions();
    fireEvent.press(screen.getByTestId('hizb-1'));
    fireEvent.press(screen.getByTestId('memorization-next'));
    expectFixedActions();
    expect(screen.getByTestId('hizb-1')).toBeDisabled();
    expect(screen.queryByTestId('dismiss-hint')).toBeNull();
    fireEvent.press(screen.getByTestId('hizb-2'));
    fireEvent.press(screen.getByTestId('memorization-next'));
    fireEvent.press(await screen.findByTestId('direction-reverse'));
    fireEvent.press(screen.getByTestId('direction-next'));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('/(app)/student'),
    );
    expect(useAuthStore.getState().role).toBe('Student');
  });
  it('blocks a claimed phone on the existing-student path before asking for profile information', async () => {
    jest.mocked(checkOnboardingPhone).mockRejectedValue(
      new ApiError({
        statusCode: 409,
        error: 'PHONE_ALREADY_CLAIMED',
        message: 'رقم الهاتف مرتبط بحساب آخر',
      }),
    );
    launch();
    fireEvent.press(screen.getByTestId('existing-student'));
    fireEvent.changeText(screen.getByTestId('phone-number'), '20123456');
    fireEvent.press(screen.getByTestId('phone-next'));
    await screen.findByText('رقم الهاتف مرتبط بحساب آخر');
    expect(screen.getByTestId('phone-next')).toBeDisabled();
    expect(screen.queryByTestId('onboarding-identity')).toBeNull();
  });
});
