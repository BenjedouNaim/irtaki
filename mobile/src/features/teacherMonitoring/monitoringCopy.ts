import { ARABIC_WEEKDAYS } from '@/features/dailyReports/utils/arabicDate';
import { formatArabicDate } from '@/shared/utils/format';
export const weekday = (date: string) =>
  ARABIC_WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay() || 7];
export const dayTitle = (date: string) =>
  `${weekday(date)} ${formatArabicDate(date, { year: false })}`;
export const weekTitle = (start: string, end: string) =>
  start.slice(0, 7) === end.slice(0, 7)
    ? `${Number(start.slice(-2))} – ${formatArabicDate(end, { year: false })}`
    : `${formatArabicDate(start, { year: false })} – ${formatArabicDate(end, { year: false })}`;
export const activityLabels = {
  memorization: 'الحفظ',
  recent: 'مراجعة الحديث',
  rotating: 'مراجعة البقية',
} as const;
export const activityKinds = ['memorization', 'recent', 'rotating'] as const;
