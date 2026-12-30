import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  correctCoverage,
  correctSupervisedCoverage,
  getSupervisedCoverage,
} from '@/shared/api/activities.client';
import {
  EditCoverageScreen,
  SupervisorCoverageScreen,
} from '../EditCoverageScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true },
  useFocusEffect: jest.fn(),
}));
jest.mock('../useStudentActivities', () => ({
  useStudentActivities: () => ({
    now: Date.parse('2026-12-29T12:00:00Z'),
    query: {
      data: {
        date: '2026-12-29',
        timezone: 'Africa/Tunis',
        coverage: {
          memorization_direction: 'forward',
          old: [],
          program: [{ start_ordinal: 3, end_ordinal: 3 }],
          revision: 'r',
        },
      },
    },
  }),
}));
jest.mock('@/shared/api/activities.client', () => ({
  correctCoverage: jest.fn(),
  correctSupervisedCoverage: jest.fn(),
  getSupervisedCoverage: jest.fn(),
}));
jest.mock('@/shared/api/onboarding.client', () => ({
  previewMemorization: async () => ({
    forward: { from: { surah: 2, ayah: 1 }, to: { surah: 2, ayah: 4 } },
    reverse: { from: { surah: 114, ayah: 1 }, to: { surah: 114, ayah: 6 } },
  }),
}));
jest.mock('@/shared/api/quran.client', () => ({
  listSurahs: async () =>
    Array.from({ length: 114 }, (_, i) => ({
      number: i + 1,
      name_ar: 'سورة',
      ayah_count: 60,
      ordinal_offset: i * 60,
    })),
  listHizbBoundaries: async () =>
    Array.from({ length: 60 }, (_, i) => ({
      hizb_number: i + 1,
      start: { surah: 1, ayah: i + 1 },
      end: { surah: 1, ayah: i + 1 },
    })),
}));

function launch(component = <EditCoverageScreen />) {
  jest.clearAllMocks();
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { gcTime: Infinity },
            mutations: { gcTime: Infinity },
          },
        })
      }
    >
      {component}
    </QueryClientProvider>,
  );
}
it('saves only a direction change with both existing ranges intact', async () => {
  launch();
  await screen.findByTestId('hizb-3');
  const press = (id: string) => fireEvent.press(screen.getByTestId(id));
  press('memorization-next');
  press('memorization-next');
  expect(await screen.findByTestId('direction-forward')).toBeChecked();
  press('direction-reverse');
  press('direction-next');
  expect(correctCoverage).not.toHaveBeenCalled();
  press('confirmation-dialog-confirm-button');
  await waitFor(() => expect(correctCoverage).toHaveBeenCalled());
  expect(jest.mocked(correctCoverage).mock.calls[0][0]).toEqual({
    revision: 'r',
    date: '2026-12-29',
    memorization_direction: 'reverse',
    old: [],
    program: [{ start_ordinal: 3, end_ordinal: 3 }],
  });
});
it('preloads existing coverage, excludes overlaps and saves both stages only after confirmation', async () => {
  launch();
  expect(await screen.findByTestId('hizb-3')).toBeDisabled();
  const press = (id: string) => fireEvent.press(screen.getByTestId(id));
  press('hizb-1');
  press('memorization-next');
  expect(screen.getByTestId('hizb-1')).toBeDisabled();
  press('hizb-2');
  press('memorization-next');
  await screen.findByTestId('direction-forward');
  press('direction-next');
  expect(screen.getByText(/ورد اليوم فورًا/)).toBeTruthy();
  expect(screen.getByText(/دورة المراجعة الجديدة اليوم/)).toBeTruthy();
  expect(correctCoverage).not.toHaveBeenCalled();
  press('confirmation-dialog-confirm-button');
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(jest.mocked(correctCoverage).mock.calls[0][0]).toEqual({
    revision: 'r',
    date: '2026-12-29',
    memorization_direction: 'forward',
    old: [{ start_ordinal: 1, end_ordinal: 1 }],
    program: [{ start_ordinal: 2, end_ordinal: 3 }],
  });
});

it('confirms the student name and saves to the selected membership only', async () => {
  const date = '2099-01-03';
  const coverage = {
    old: [],
    program: [],
    revision: 'r2',
    memorization_direction: 'reverse' as const,
  };
  jest.mocked(getSupervisedCoverage).mockResolvedValue({
    date,
    timezone: 'Africa/Tunis',
    full_name: 'محمد علي',
    coverage,
  });
  launch(<SupervisorCoverageScreen membershipId="member-1" date={date} />);
  await screen.findByTestId('hizb-3');
  const press = (id: string) => fireEvent.press(screen.getByTestId(id));
  press('memorization-next');
  press('memorization-next');
  expect(await screen.findByTestId('direction-reverse')).toBeChecked();
  press('direction-forward');
  press('direction-next');
  expect(screen.getByText('حفظ تعديلات محفوظ محمد علي؟')).toBeTruthy();
  press('confirmation-dialog-confirm-button');
  await waitFor(() =>
    expect(correctSupervisedCoverage).toHaveBeenCalledWith('member-1', {
      ...coverage,
      date,
      memorization_direction: 'forward',
    }),
  );
  expect(correctCoverage).not.toHaveBeenCalled();
});
