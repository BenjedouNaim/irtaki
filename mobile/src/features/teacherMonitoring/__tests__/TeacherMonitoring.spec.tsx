import React from 'react';
import {
  render,
  screen,
  fireEvent,
  cleanup,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TeacherGroupScreen } from '../TeacherGroupScreen';
import { TeacherStudentScreen } from '../TeacherStudentScreen';
import { TeacherDayScreen } from '../TeacherDayScreen';
import * as api from '@/shared/api/teacher-monitoring.client';
import * as quran from '@/shared/api/quran.client';
import { useAuthStore } from '@/shared/auth';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  router: { back: jest.fn() },
}));
jest.mock('@/shared/api/teacher-monitoring.client');
jest.mock('@/shared/api/quran.client');

const range = { from: { surah: 2, ayah: 10 }, to: { surah: 2, ayah: 20 } };
const second = { from: { surah: 2, ayah: 25 }, to: { surah: 2, ayah: 35 } };
const data: api.TeacherStudentActivity = {
  membership_id: 'm',
  full_name: 'محمد علي',
  group_name: 'حلقة النور',
  today: '2026-12-07',
  week_start: '2026-12-07',
  week_end: '2026-12-13',
  week_offset: 0,
  has_previous: true,
  days: [
    {
      date: '2026-12-07',
      activity: {
        date: '2026-12-07',
        recitation: false,
        memorization: { ...range, completed: true, max_end_ayah: 30 },
        recent: { ranges: [range, second], pages: 10, completed: true },
        rotating: { ranges: [], pages: 0, completed: false },
      },
    },
    { date: '2026-12-08', activity: null },
  ],
  progress: {
    oldComplete: 0,
    programComplete: 1,
    totalComplete: 1,
    grid: Array.from({ length: 60 }, (_, i) => ({
      number: i + 1,
      old: 0,
      program: i === 0 ? 1 : 0,
      spans: [],
    })),
  },
};

let client: QueryClient;
function launch(component: React.ReactNode) {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>{component}</QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.getState().setSession('token', 'Teacher', 't1');
  jest
    .mocked(quran.listSurahs)
    .mockResolvedValue([
      { number: 2, name_ar: 'البقرة', ayah_count: 286, ordinal_offset: 7 },
    ]);
  jest.mocked(api.getTeacherStudentActivity).mockImplementation((_id, offset) =>
    Promise.resolve(
      offset === 0
        ? data
        : {
            ...data,
            week_offset: 1,
            has_previous: false,
            week_start: '2026-11-30',
            week_end: '2026-12-06',
            days: [{ date: '2026-12-06', activity: null }],
          },
    ),
  );
});
afterEach(() => {
  cleanup();
  client?.clear();
});

it('shows weekly completion counts and opens the student', async () => {
  jest.mocked(api.getTeacherGroupActivity).mockResolvedValue({
    group: { id: 'g', name: 'حلقة النور', recitation_day: 7 },
    today: '2026-12-07',
    week_start: '2026-12-07',
    week_end: '2026-12-13',
    students: [
      {
        membership_id: 'm',
        full_name: 'محمد علي',
        counts: {
          memorization: { completed: 1, expected: 1 },
          recent: { completed: 0, expected: 1 },
          rotating: { completed: 0, expected: 0 },
        },
      },
    ],
  });
  launch(<TeacherGroupScreen id="g" />);
  const row = await screen.findByTestId('teacher-student-m');
  expect(screen.getByText('اليوم: الاثنين')).toBeTruthy();
  expect(screen.getByText(/1\/1/)).toBeTruthy();
  expect(screen.getByText(/0\/1/)).toBeTruthy();
  expect(screen.getByText('—')).toBeTruthy();
  fireEvent.press(row);
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/(app)/teacher/memberships/[id]/performance',
    params: { id: 'm' },
  });
});

it('shows actual portions, opens an elapsed day, navigates weeks and reuses the progress grid', async () => {
  launch(<TeacherStudentScreen id="m" />);
  const day = await screen.findByTestId('teacher-day-2026-12-07');
  expect(screen.getAllByText('البقرة، 10 إلى 20')).toHaveLength(2);
  expect(screen.getByText('مقطعان')).toBeTruthy();
  expect(screen.getByTestId('teacher-day-2026-12-08')).toBeDisabled();
  fireEvent.press(day);
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/(app)/teacher/memberships/[id]/activity-day',
    params: { id: 'm', date: '2026-12-07', offset: '0' },
  });
  expect(screen.getByLabelText('الأسبوع التالي')).toBeDisabled();
  fireEvent.press(screen.getByLabelText('الأسبوع السابق'));
  await screen.findByText('أسبوع سابق');
  expect(screen.getByLabelText('الأسبوع السابق')).toBeDisabled();
  fireEvent.press(screen.getByLabelText('الأسبوع التالي'));
  await screen.findByText('الأسبوع الحالي');
  fireEvent.press(screen.getByTestId('teacher-student-tabs-progress'));
  expect(await screen.findByTestId('student-progress-grid')).toBeTruthy();
});

it('shows all exact ranges and exposes no editable task controls', async () => {
  launch(<TeacherDayScreen id="m" date="2026-12-07" offset={0} />);
  expect(
    await screen.findByText('سورة البقرة، من الآية 25 إلى الآية 35'),
  ).toBeTruthy();
  expect(
    screen.getByText('سورة البقرة، من الآية 10 إلى الآية 20'),
  ).toBeTruthy();
  expect(screen.getByText('تمّ الحفظ')).toBeTruthy();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByText('تعديل')).toBeNull();
});
