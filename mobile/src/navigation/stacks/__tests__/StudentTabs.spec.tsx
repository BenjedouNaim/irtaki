import React from 'react';
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StudentTabs } from '../StudentTabs';
import { RevisionCycleScreen } from '@/features/studentActivities/RevisionCycleScreen';
import * as activities from '@/shared/api/activities.client';
import * as meApi from '@/shared/api/me.client';
import * as membershipsApi from '@/shared/api/memberships.client';
import * as quranApi from '@/shared/api/quran.client';
import * as paymentsApi from '@/shared/api/payments.client';
import { useAuthStore } from '@/shared/auth';
import { arabicText } from '@/shared/theme/arabicText';
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/shared/components/ModalSheet', () => ({
  ModalSheet: ({
    title,
    children,
    onClose,
  }: import('@/shared/components/nativeSheetState').ModalSheetProps) => {
    const { View, Text, Pressable } = jest.requireActual('react-native');
    return (
      <View>
        <Text>{title}</Text>
        <Pressable accessibilityLabel="إغلاق" onPress={onClose} />
        {children}
      </View>
    );
  },
}));
jest.mock('@/shared/api/activities.client');
jest.mock('@/shared/api/me.client');
jest.mock('@/shared/api/memberships.client');
jest.mock('@/shared/api/quran.client');
jest.mock('@/shared/api/payments.client');
const data: activities.StudentActivities = {
  date: '2026-12-06',
  recitation: false,
  memorization: {
    from: { surah: 2, ayah: 1 },
    to: { surah: 2, ayah: 5 },
    max_end_ayah: 285,
    completed: false,
  },
  recent: {
    ranges: [{ from: { surah: 1, ayah: 1 }, to: { surah: 1, ayah: 7 } }],
    pages: 1,
    completed: false,
  },
  rotating: {
    ranges: [{ from: { surah: 2, ayah: 1 }, to: { surah: 2, ayah: 10 } }],
    pages: 1,
    completed: false,
  },
  cycle: {
    start_date: '2026-12-06',
    day: 1,
    length: 1,
    ahzabs: 1,
    pages: 10,
    portions: [
      {
        ranges: [{ from: { surah: 2, ayah: 1 }, to: { surah: 2, ayah: 10 } }],
        pages: 10,
      },
    ],
  },
  progress: {
    oldComplete: 1,
    programComplete: 2,
    totalComplete: 3,
    grid: Array.from({ length: 60 }, (_, i) => ({
      number: i + 1,
      old: 0,
      program: 0,
      spans: [],
    })),
  },
};
let client: QueryClient;
function launch(component = <StudentTabs />) {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { gcTime: 0 },
    },
  });
  render(
    <QueryClientProvider client={client}>{component}</QueryClientProvider>,
  );
}
describe('Student daily activities', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.getState().setSession('token', 'Student', 'u1');
    jest.mocked(activities.getStudentActivities).mockResolvedValue(data);
    jest.mocked(meApi.getMe).mockResolvedValue({
      id: 'u1',
      role: 'Student',
      email: 's@example.com',
      full_name: 'محمد',
      gender: 'Male',
      timezone: 'Africa/Tunis',
    });
    jest.mocked(membershipsApi.getMyMembership).mockResolvedValue({
      id: 'm1',
      group: {
        id: 'g1',
        name: 'حلقة الفجر',
        recitation_day: 5,
        enrollment_status: 'Closed',
      },
      started_at: '2026-12-06',
      state: 'Active',
    });
    jest.mocked(paymentsApi.getMyPayments).mockResolvedValue({
      cycles: [],
      next_due_date: '2027-01-01',
      arrears_count: 0,
    });
    jest.mocked(quranApi.listSurahs).mockResolvedValue([
      { number: 1, name_ar: 'الفاتحة', ayah_count: 7, ordinal_offset: 0 },
      { number: 2, name_ar: 'البقرة', ayah_count: 285, ordinal_offset: 7 },
    ]);
  });
  afterEach(() => {
    cleanup();
    client?.clear();
  });
  it('retains the greeting, profile link and payment tab', async () => {
    launch();
    await screen.findByText('ورد اليوم');
    expect(screen.getByTestId('home-header-greeting').props.children).toMatch(
      /محمد/,
    );
    expect(
      screen.getByTestId('home-header-membership').props.children,
    ).toContain('حلقة الفجر');
    expect(screen.getByTestId('home-header-greeting')).toHaveStyle(arabicText);
    expect(screen.getByTestId('home-header-membership')).toHaveStyle(
      arabicText,
    );
    fireEvent.press(screen.getByTestId('profile-button'));
    expect(mockPush).toHaveBeenCalledWith('/(app)/profile');
    fireEvent.press(screen.getByTestId('student-tab-bar-payment'));
    expect(await screen.findByText('الدفع قريبًا')).toBeTruthy();
    expect(paymentsApi.getMyPayments).not.toHaveBeenCalled();
  });
  it('shows the three tasks, only completed labels appear after marking', async () => {
    launch();
    await screen.findByText('ورد اليوم');
    expect(screen.queryByText('تمّت المراجعة')).toBeNull();
    jest.mocked(activities.updateStudentActivity).mockResolvedValue({
      ...data,
      recent: { ...data.recent, completed: true },
    });
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'مراجعة المحفوظ الحديث' }),
    );
    await screen.findByText('تمّت المراجعة');
    expect(activities.updateStudentActivity).toHaveBeenCalledWith({
      date: data.date,
      activity: 'recent',
      completed: true,
    });
  });
  it('hides memorization on recitation day', async () => {
    jest
      .mocked(activities.getStudentActivities)
      .mockResolvedValue({ ...data, recitation: true, memorization: null });
    launch();
    await screen.findByText('ورد اليوم');
    expect(screen.queryByRole('checkbox', { name: 'الحفظ' })).toBeNull();
    expect(
      screen.getByRole('checkbox', { name: 'مراجعة المحفوظ الحديث' }),
    ).toBeTruthy();
  });
  it('opens the cycle and shows read-only progress', async () => {
    launch();
    fireEvent.press(await screen.findByText('دورة المراجعة'));
    expect(mockPush).toHaveBeenCalledWith('/(app)/student/revision-cycle');
    fireEvent.press(screen.getByTestId('student-tab-bar-progress'));
    await waitFor(() =>
      expect(screen.getByTestId('student-progress-grid')).toBeTruthy(),
    );
    expect(screen.queryByText('سجلّ التقارير')).toBeNull();
  });
  it('opens the revision cycle details and official table', async () => {
    launch(<RevisionCycleScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'اليوم 1' }));
    expect(screen.getByText('تفاصيل المراجعة')).toBeTruthy();
    expect(screen.getByText('من الآية 1 إلى الآية 10')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('إغلاق'));
    fireEvent.press(screen.getByLabelText('كيف تُقسّم المراجعة؟'));
    expect(screen.getByText('أكثر من 45 حزبًا')).toBeTruthy();
    fireEvent.press(screen.getByText('فهمت'));
    expect(screen.queryByText('أكثر من 45 حزبًا')).toBeNull();
  });
  it('edits only the memorization endpoint and rejects invalid boundaries', async () => {
    launch();
    fireEvent.press(await screen.findByText('تعديل'));
    const input = screen.getByLabelText('آخر آية');
    fireEvent.changeText(input, '999');
    expect(screen.getByRole('button', { name: 'تأكيد' })).toBeDisabled();
    fireEvent.changeText(input, '8');
    jest.mocked(activities.updateStudentActivity).mockResolvedValue({
      ...data,
      memorization: { ...data.memorization!, to: { surah: 2, ayah: 8 } },
    });
    fireEvent.press(screen.getByRole('button', { name: 'تأكيد' }));
    await waitFor(() =>
      expect(activities.updateStudentActivity).toHaveBeenCalledWith({
        date: data.date,
        activity: 'memorization',
        end_ayah: 8,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText('تعديل ورد الحفظ')).toBeNull(),
    );
  });
});
