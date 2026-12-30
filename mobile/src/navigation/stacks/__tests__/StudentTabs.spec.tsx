import React from 'react';
import { Linking } from 'react-native';
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSessionDraft } from '@/features/studentActivities/session-draft';
import { StudentTabs } from '../StudentTabs';
import StudentActivityDayRoute from '@/app/(app)/student/activity-day';
import { RevisionCycleScreen } from '@/features/studentActivities/RevisionCycleScreen';
import * as activities from '@/shared/api/activities.client';
import * as meApi from '@/shared/api/me.client';
import * as membershipsApi from '@/shared/api/memberships.client';
import * as quranApi from '@/shared/api/quran.client';
import { useAuthStore } from '@/shared/auth';
import { arabicText } from '@/shared/theme/arabicText';
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => ({ date: '2026-12-06', offset: '0' }),
}));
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
const data: activities.StudentActivities = {
  date: '2026-12-06',
  timezone: 'Africa/Tunis',
  recitation: false,
  memorization: {
    from: { surah: 2, ayah: 1 },
    to: { surah: 2, ayah: 5 },
    max_end_ayah: 285,
    hifdh: { completed: false, timing: null },
    repetition: { completed: false, timing: null },
    tafsir: { completed: false },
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
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-06T12:00:00Z'));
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
      },
      started_at: '2026-12-06',
      state: 'Active',
    });
    jest.mocked(quranApi.listSurahs).mockResolvedValue([
      { number: 1, name_ar: 'الفاتحة', ayah_count: 7, ordinal_offset: 0 },
      { number: 2, name_ar: 'البقرة', ayah_count: 285, ordinal_offset: 7 },
    ]);
  });
  afterEach(() => {
    cleanup();
    client?.clear();
    jest.restoreAllMocks();
  });
  it('retains the greeting, profile link and payment tab', async () => {
    launch();
    await screen.findByText('ورد الأحد');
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
  });
  it('offers a one-way switch only after midnight when required tasks are complete', async () => {
    jest.mocked(Date.now).mockReturnValue(Date.parse('2026-12-07T03:40:00Z'));
    jest.mocked(activities.getStudentActivities).mockResolvedValue({
      ...data,
      memorization: {
        ...data.memorization!,
        completed: true,
        tafsir: { completed: false },
      },
      recent: { ...data.recent, completed: true },
      rotating: { ...data.rotating, completed: true },
    });
    jest
      .mocked(activities.updateStudentActivity)
      .mockResolvedValue({ ...data, date: '2026-12-07' });
    launch();
    const go = await screen.findByText('الانتقال إلى ورد الاثنين');
    expect(screen.getByText('أتممت وردك').props.numberOfLines).toBe(1);
    fireEvent.press(go);
    expect(activities.updateStudentActivity).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('confirmation-dialog-confirm-button'));
    await screen.findByText('ورد الاثنين');
    expect(activities.updateStudentActivity).toHaveBeenCalledWith({
      activity: 'advance',
      date: data.date,
    });
    expect(screen.queryByText('الانتقال إلى ورد الاثنين')).toBeNull();
  });
  it('opens weekly history, shows saved attendance, and opens the selected day', async () => {
    const history: activities.StudentActivityWeek = {
      today: data.date,
      timezone: data.timezone,
      week_start: '2026-12-05',
      week_end: '2026-12-11',
      week_offset: 0,
      has_previous: true,
      attendance: null,
      summary: {
        counts: {
          memorization: { completed: 4, expected: 6 },
          recent: { completed: 5, expected: 6 },
          rotating: { completed: 0, expected: 6 },
        },
        memorized_pages: 2.49,
        reviewed_pages: { recent: 51.3, rotating: 0 },
      },
      days: [
        { date: '2026-12-05', activity: null },
        { date: data.date, activity: data },
      ],
    };
    const previousDay = '2026-11-29';
    jest
      .mocked(activities.getStudentActivityWeek)
      .mockImplementation(async (offset) =>
        offset === 0
          ? history
          : {
              ...history,
              week_start: '2026-11-28',
              week_end: '2026-12-04',
              week_offset: 1,
              has_previous: false,
              attendance: false,
              days: [
                { date: previousDay, activity: { ...data, date: previousDay } },
              ],
            },
      );

    launch();
    fireEvent.press(screen.getByRole('tab', { name: 'السجلّ' }));
    expect(await screen.findByText('لم يُسجّل الحضور')).toBeTruthy();
    expect(screen.getByText('الحفظ والتكرار')).toBeTruthy();
    expect(screen.getByText('4 من 6')).toBeTruthy();
    expect(screen.getByText('نحو 2.5 صفحة')).toBeTruthy();
    expect(screen.getByText('نحو 51.3 صفحة')).toBeTruthy();
    expect(screen.getByText('0 صفحة')).toBeTruthy();
    expect(screen.queryByTestId('student-day-2026-12-05')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'الأسبوع التالي' }),
    ).toBeDisabled();
    fireEvent.press(screen.getByRole('button', { name: 'الأسبوع السابق' }));
    expect(await screen.findByText('غائب')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'الأسبوع السابق' }),
    ).toBeDisabled();
    expect(screen.getByText('البقرة، 1 إلى 5')).toBeTruthy();
    fireEvent.press(screen.getByTestId(`student-day-${previousDay}`));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(app)/student/activity-day',
      params: { date: previousDay, offset: '1' },
    });
    fireEvent.press(screen.getByRole('button', { name: 'الأسبوع التالي' }));
    expect(await screen.findByText('لم يُسجّل الحضور')).toBeTruthy();
    expect(activities.updateStudentActivity).not.toHaveBeenCalled();
  });
  it('shows unfinished tafsir as an optional read-only task in the student day', async () => {
    jest.mocked(activities.getStudentActivityWeek).mockResolvedValueOnce({
      today: data.date,
      timezone: data.timezone,
      week_start: '2026-12-05',
      week_end: '2026-12-11',
      week_offset: 0,
      has_previous: false,
      attendance: null,
      days: [{ date: data.date, activity: data }],
    });
    launch(<StudentActivityDayRoute />);
    expect(await screen.findByText('التفسير')).toBeTruthy();
    expect(screen.getByText('اختياري')).toBeTruthy();
    expect(screen.getByLabelText('التفسير، غير مكتمل')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'التفسير' })).toBeNull();
  });
  it('shows the three tasks, only completed labels appear after marking', async () => {
    launch();
    await screen.findByText('ورد الأحد');
    expect(screen.queryByText('تمّت المراجعة')).toBeNull();
    jest.mocked(activities.updateStudentActivity).mockResolvedValue({
      ...data,
      recent: { ...data.recent, completed: true },
    });
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'مراجعة المحفوظ الجديد' }),
    );
    await screen.findByText('تمّت المراجعة');
    expect(activities.updateStudentActivity).toHaveBeenCalledWith({
      date: data.date,
      activity: 'recent',
      completed: true,
    });
  });
  it('hides memorization on recitation day', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    jest
      .mocked(activities.getStudentActivities)
      .mockResolvedValue({ ...data, recitation: true, memorization: null });
    launch();
    await screen.findByText('ورد الأحد');
    expect(screen.queryByTestId('open-hifdh-session')).toBeNull();
    expect(screen.queryByRole('link', { name: 'اقرأ التفسير' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'التفسير' })).toBeNull();
    expect(
      screen.getByRole('checkbox', { name: 'مراجعة المحفوظ الجديد' }),
    ).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'مشاركة على واتساب' }));
    const draft = new URL(open.mock.calls[0][0]).searchParams.get('text');
    expect(draft).toContain('*اليوم يوم التسميع*');
    expect(draft).not.toContain('*الحفظ*');
    expect(draft).not.toContain('*التكرار*');
    expect(draft).not.toContain('التفسير');
    expect(draft).toContain('❌ *مراجعة المحفوظ الجديد*');
  });
  it.each([
    { surah: 1, start: 1, reader: 2 },
    { surah: 5, start: 2, reader: 1 },
    { surah: 114, start: 3, reader: 3 },
  ])(
    'opens the tafsir reader for Madani-last $surah:$start at $reader',
    async ({ surah, start, reader }) => {
      const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
      jest.mocked(activities.getStudentActivities).mockResolvedValue({
        ...data,
        memorization: {
          ...data.memorization!,
          from: { surah, ayah: start },
          to: { surah, ayah: start + 1 },
        },
      });
      launch();
      fireEvent.press(
        await screen.findByRole('link', { name: 'اقرأ التفسير' }),
      );
      expect(open).toHaveBeenCalledWith(
        `https://quranenc.com/ar/browse/arabic_mokhtasar/${surah}#ayah-${reader}`,
      );
      expect(activities.updateStudentActivity).not.toHaveBeenCalled();
    },
  );
  it('lets the student retry when the tafsir link fails to open', async () => {
    const open = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValueOnce(new Error('No app handler'))
      .mockResolvedValueOnce(undefined);
    launch();
    const link = await screen.findByRole('link', { name: 'اقرأ التفسير' });
    fireEvent.press(link);
    expect(await screen.findByText(/تعذّر فتح التفسير/)).toBeTruthy();
    fireEvent.press(link);
    expect(open).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/تعذّر فتح التفسير/)).toBeNull();
  });
  it('records optional tafsir independently and shares its saved status', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    jest
      .mocked(activities.updateStudentActivity)
      .mockResolvedValueOnce({
        ...data,
        memorization: { ...data.memorization!, tafsir: { completed: true } },
      })
      .mockResolvedValueOnce(data);
    launch();
    const toggle = await screen.findByRole('checkbox', { name: 'التفسير' });
    expect(screen.getByText('اختياري')).toBeTruthy();
    expect(toggle).not.toBeChecked();
    fireEvent.press(toggle);
    await waitFor(() => expect(toggle).toBeChecked());
    expect(activities.updateStudentActivity).toHaveBeenLastCalledWith({
      date: data.date,
      activity: 'tafsir',
      completed: true,
    });
    expect(screen.getByTestId('open-hifdh-session')).toBeEnabled();
    fireEvent.press(screen.getByRole('button', { name: 'مشاركة على واتساب' }));
    const draft = new URL(open.mock.calls[0][0]).searchParams.get('text');
    expect(draft).toContain('✅ *التفسير (اختياري)*');
    fireEvent.press(toggle);
    await waitFor(() => expect(toggle).not.toBeChecked());
    expect(activities.updateStudentActivity).toHaveBeenLastCalledWith({
      date: data.date,
      activity: 'tafsir',
      completed: false,
    });
  });
  it('opens WhatsApp with all assigned tasks even when none are complete', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    launch();
    const button = await screen.findByRole('button', {
      name: 'مشاركة على واتساب',
    });
    expect(button).toBeEnabled();
    fireEvent.press(button);
    const url = new URL(open.mock.calls[0][0]);
    expect(url.protocol).toBe('whatsapp:');
    expect(url.host).toBe('send');
    expect(url.searchParams.get('text')).toBe(
      '📅 *ورد يوم الأحد 6 ديسمبر*\n*الطالب* محمد\n\n' +
        '❌ *الحفظ*\nسورة البقرة، من الآية 1 إلى الآية 5\n\n' +
        '❌ *التكرار*\n50 مرة في مجلس واحد\n\n' +
        '❌ *التفسير (اختياري)*\n\n' +
        '❌ *مراجعة المحفوظ الجديد*\nسورة الفاتحة، من الآية 1 إلى الآية 7\n\n' +
        '❌ *مراجعة بقية المحفوظ*\nسورة البقرة، من الآية 1 إلى الآية 10',
    );
    expect(activities.updateStudentActivity).not.toHaveBeenCalled();
  });
  it('shares the saved times, independent completion statuses, and feminine label', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    jest.mocked(meApi.getMe).mockResolvedValue({
      id: 'u1',
      role: 'Student',
      email: 's@example.com',
      full_name: 'مريم بن علي',
      gender: 'Female',
      timezone: 'Africa/Tunis',
    });
    jest.mocked(activities.getStudentActivities).mockResolvedValue({
      ...data,
      memorization: {
        ...data.memorization!,
        hifdh: {
          completed: true,
          timing: {
            started_at: '2026-12-06T16:10:00Z',
            ended_at: '2026-12-06T16:24:00Z',
            duration_seconds: 720,
          },
        },
      },
      recent: { ...data.recent, completed: true },
      rotating: { ...data.rotating, ranges: [] },
    });
    launch();
    await screen.findByText('تمّ الحفظ');
    fireEvent.press(screen.getByRole('button', { name: 'مشاركة على واتساب' }));
    const draft = new URL(open.mock.calls[0][0]).searchParams.get('text');
    expect(draft).toContain('*الطالبة* مريم بن علي');
    expect(draft).toContain('✅ *الحفظ*');
    expect(draft).toContain('من 17:10 إلى 17:24 · 12 دقيقة');
    expect(draft).toContain('❌ *التكرار*');
    expect(draft).toContain('✅ *مراجعة المحفوظ الجديد*');
    expect(draft).not.toContain('مراجعة بقية المحفوظ');
    expect(draft).toContain('❌ *التفسير (اختياري)*');
  });
  it('shows a recoverable error when WhatsApp cannot open', async () => {
    jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValue(new Error('No app handler'));
    launch();
    const button = await screen.findByRole('button', {
      name: 'مشاركة على واتساب',
    });
    fireEvent.press(button);
    expect(await screen.findByText(/تعذّر فتح واتساب/)).toBeTruthy();
    expect(button).toBeEnabled();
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
  it('chooses a surah and start, disallows covered verses and saves the whole range', async () => {
    jest.mocked(quranApi.listSurahs).mockResolvedValue([
      { number: 1, name_ar: 'الفاتحة', ayah_count: 7, ordinal_offset: 0 },
      { number: 2, name_ar: 'البقرة', ayah_count: 285, ordinal_offset: 7 },
      { number: 3, name_ar: 'آل عمران', ayah_count: 200, ordinal_offset: 292 },
    ]);
    const coverage = {
      revision: 'r',
      old: [{ start_ordinal: 1, end_ordinal: 7 }],
      program: [{ start_ordinal: 348, end_ordinal: 349 }],
    };
    jest
      .mocked(activities.getStudentActivities)
      .mockResolvedValue({ ...data, coverage });
    jest.mocked(activities.updateStudentActivity).mockResolvedValue({
      ...data,
      coverage,
      memorization: {
        ...data.memorization!,
        from: { surah: 3, ayah: 50 },
        to: { surah: 3, ayah: 55 },
      },
    });
    useSessionDraft
      .getState()
      .start(
        { userId: 'u1', kind: 'memorization', date: data.date },
        Date.now(),
      );
    launch();
    fireEvent.press(await screen.findByText('تعديل'));
    fireEvent.press(screen.getByTestId('memo-surah'));
    expect(screen.queryByTestId('surah-row-1')).toBeNull();
    fireEvent.press(screen.getByTestId('surah-row-3'));
    const start = screen.getByLabelText('أول آية'),
      end = screen.getByLabelText('آخر آية');
    const confirm = screen.getByRole('button', { name: 'تأكيد' });
    fireEvent.changeText(start, '56');
    expect(confirm).toBeDisabled();
    fireEvent.changeText(start, '50');
    fireEvent.changeText(end, '58');
    expect(confirm).toBeDisabled();
    fireEvent.changeText(end, '55');
    expect(screen.getByText(/سيُصفّر مؤقّت الحفظ/)).toBeTruthy();
    fireEvent.press(confirm);
    await waitFor(() =>
      expect(activities.updateStudentActivity).toHaveBeenCalledWith({
        date: data.date,
        activity: 'memorization',
        surah: 3,
        start_ayah: 50,
        end_ayah: 55,
      }),
    );
    await screen.findByText('من الآية 50 إلى الآية 55');
    expect(useSessionDraft.getState().draft).toBeNull();
  });
  it('locks the starting position once hifdh is complete', async () => {
    jest.mocked(activities.getStudentActivities).mockResolvedValue({
      ...data,
      coverage: { old: [], program: [], revision: 'r' },
      memorization: {
        ...data.memorization!,
        hifdh: { completed: true, timing: null },
      },
    });
    launch();
    fireEvent.press(await screen.findByText('تعديل'));
    expect(screen.queryByTestId('memo-surah')).toBeNull();
    expect(screen.queryByLabelText('أول آية')).toBeNull();
    expect(screen.getByLabelText('آخر آية')).toBeEnabled();
  });
  it('edits only the memorization endpoint and rejects invalid boundaries', async () => {
    const memo = {
      ...data.memorization!,
      page_estimates: [0.14, 0.24, 0.25, 0.38, 0.49, 0.55, 0.69, 0.81],
    };
    jest
      .mocked(activities.getStudentActivities)
      .mockResolvedValueOnce({ ...data, memorization: memo });
    launch();
    expect(
      await screen.findByText('من الآية 1 إلى الآية 5 · نحو 0.5 صفحة'),
    ).toBeTruthy();
    fireEvent.press(await screen.findByText('تعديل'));
    expect(screen.getByText('نحو 0.5 صفحة')).toBeTruthy();
    const input = screen.getByLabelText('آخر آية');
    fireEvent.changeText(input, '999');
    expect(screen.getByRole('button', { name: 'تأكيد' })).toBeDisabled();
    expect(screen.queryByText('نحو 0.5 صفحة')).toBeNull();
    fireEvent.changeText(input, '8');
    expect(screen.getByText('نحو 0.8 صفحة')).toBeTruthy();
    expect(activities.updateStudentActivity).not.toHaveBeenCalled();
    jest.mocked(activities.updateStudentActivity).mockResolvedValue({
      ...data,
      memorization: { ...memo, to: { surah: 2, ayah: 8 } },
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
    expect(
      screen.getByText('من الآية 1 إلى الآية 8 · نحو 0.8 صفحة'),
    ).toBeTruthy();
  });
});
