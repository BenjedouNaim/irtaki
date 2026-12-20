import { formatArabicDate } from '@/features/dailyReports/utils/arabicDate';
import {
  REQUIRED_REPETITIONS,
  type SessionTiming,
  type StudentActivities,
} from '@/shared/api/activities.client';
import type { MeResponse } from '@/shared/api/me.client';
import type { SurahDto } from '@/shared/api/quran.client';
import { rangeText } from './ActivitySheets';
import { clockText, durationText } from './session-time';

const status = (completed: boolean) => (completed ? '✅' : '❌');

function timingLine(
  timing: SessionTiming | null | undefined,
  timezone: string,
) {
  if (!timing) return '';
  const start = clockText(timing.started_at, timezone);
  const end = clockText(timing.ended_at, timezone);
  return `\nمن ${start} إلى ${end} · ${durationText(timing.duration_seconds)}`;
}

export function dailyWhatsAppMessage(
  activity: StudentActivities,
  surahs: readonly SurahDto[],
  profile?: Pick<MeResponse, 'full_name' | 'gender'>,
) {
  const header = [`📅 *ورد يوم ${formatArabicDate(activity.date)}*`];
  const name = profile?.full_name?.trim().replace(/\s+/g, ' ');
  if (name) {
    const label =
      profile?.gender === 'Female'
        ? 'الطالبة'
        : profile?.gender === 'Male'
          ? 'الطالب'
          : 'الاسم';
    header.push(`*${label}* ${name}`);
  }
  const sections = [header.join('\n')];
  const memo = activity.memorization;
  if (activity.recitation) {
    sections.push('*اليوم يوم التسميع*');
  } else if (memo) {
    sections.push(
      `${status(memo.hifdh?.completed ?? memo.completed)} *الحفظ*\n${rangeText(memo, surahs)}${timingLine(memo.hifdh?.timing, activity.timezone)}`,
    );
    sections.push(
      memo.completed && !memo.repetition
        ? '*التكرار*\nغير مسجّل'
        : `${status(memo.repetition?.completed ?? false)} *التكرار*\n${REQUIRED_REPETITIONS} مرة في مجلس واحد${timingLine(memo.repetition?.timing, activity.timezone)}`,
    );
    if (memo.tafsir) {
      sections.push(`${status(memo.tafsir.completed)} *التفسير (اختياري)*`);
    }
  }

  const revisions = [
    { title: 'مراجعة المحفوظ الحديث', task: activity.recent },
    { title: 'مراجعة بقية المحفوظ', task: activity.rotating },
  ];
  for (const { title, task } of revisions) {
    if (task.ranges.length) {
      const ranges = task.ranges.map((range) => rangeText(range, surahs));
      sections.push(
        `${status(task.completed)} *${title}*\n${ranges.join('\n')}`,
      );
    }
  }

  return sections.join('\n\n');
}
