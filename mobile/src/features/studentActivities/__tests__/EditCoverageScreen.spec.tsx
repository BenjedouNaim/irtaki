import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { router } from 'expo-router';
import { correctCoverage } from '@/shared/api/activities.client';
import { EditCoverageScreen } from '../EditCoverageScreen';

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

it('preloads existing coverage, excludes overlaps and saves both stages only after confirmation', async () => {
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
      <EditCoverageScreen />
    </QueryClientProvider>,
  );
  expect(await screen.findByTestId('hizb-3')).toBeDisabled();
  const press = (id: string) => fireEvent.press(screen.getByTestId(id));
  press('hizb-1');
  press('memorization-next');
  expect(screen.getByTestId('hizb-1')).toBeDisabled();
  press('hizb-2');
  press('memorization-next');
  expect(screen.getByText(/ورد اليوم فورًا/)).toBeTruthy();
  expect(screen.getByText(/دورة المراجعة الجديدة اليوم/)).toBeTruthy();
  expect(correctCoverage).not.toHaveBeenCalled();
  press('confirmation-dialog-confirm-button');
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(jest.mocked(correctCoverage).mock.calls[0][0]).toEqual({
    revision: 'r',
    date: '2026-12-29',
    old: [{ start_ordinal: 1, end_ordinal: 1 }],
    program: [{ start_ordinal: 2, end_ordinal: 3 }],
  });
});
