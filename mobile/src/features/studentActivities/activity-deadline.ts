import type { StudentActivities } from '@/shared/api/activities.client';
import type { SessionDraft } from './session-draft';
import { clockInstant, sessionDate } from './session-time';

export const shiftDay = (day: string, offset: number) =>
  new Date(Date.parse(day + 'T12:00:00Z') + offset * 86400000)
    .toISOString()
    .slice(0, 10);
export function deadline(day: string, zone: string) {
  const next = shiftDay(day, 1);
  return clockInstant(next, '08:00', zone) ?? Date.parse(next + 'T08:00:00Z');
}
export function preferredDay(
  now: number,
  zone: string,
  draft: SessionDraft | null,
  user: string | null,
) {
  const today = sessionDate(now, zone);
  const prior = shiftDay(today, -1);
  const cutoff = deadline(prior, zone);
  return now < cutoff ||
    (draft &&
      draft.userId === user &&
      draft.date === prior &&
      draft.startedAt < cutoff)
    ? prior
    : today;
}
export function mandatoryComplete(d: StudentActivities) {
  return (
    (!d.memorization || d.memorization.completed) &&
    (!d.recent.ranges.length || d.recent.completed) &&
    (!d.rotating.ranges.length || d.rotating.completed)
  );
}
function unit(n: number, hour: boolean) {
  if (n === 1) return hour ? 'ساعة' : 'دقيقة';
  if (n === 2) return hour ? 'ساعتان' : 'دقيقتان';
  const digits = String(n);
  return (
    digits +
    ' ' +
    (hour ? (n <= 10 ? 'ساعات' : 'ساعة') : n <= 10 ? 'دقائق' : 'دقيقة')
  );
}
export function countdown(ms: number, complete: boolean) {
  if (complete) return { text: 'أتممت وردك', tone: 'success' } as const;
  const minutes = Math.ceil(ms / 60000);
  const h = Math.floor(minutes / 60),
    m = minutes % 60;
  const tone =
    ms <= 7200000 ? 'error' : ms <= 28800000 ? 'warning' : 'secondary';
  return {
    tone,
    text:
      minutes <= 0
        ? 'أتمّ الجلسة الحالية للانتقال إلى الورد التالي'
        : 'متبقّي ' +
          [h && unit(h, true), m && unit(m, false)].filter(Boolean).join(' و'),
  } as const;
}
