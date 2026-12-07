import {
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  TeacherMonitoringRepository,
  type MonitoringStudent,
} from '../infrastructure/teacher-monitoring.repository';
import {
  SURAH_REPOSITORY,
  type ISurahRepository,
  type SurahRecord,
} from '../domain/surah.repository.interface';
import {
  HIZB_BOUNDARY_REPOSITORY,
  type IHizbBoundaryRepository,
  type HizbBoundaryRecord,
} from '../domain/hizb-boundary.repository.interface';
import {
  addDays,
  isoDayOfWeek,
  localDateInTimezone,
} from '../../reports/domain/local-date';
import { reportingWeekContaining } from '../../reports/domain/reporting-week';
import {
  describeDay,
  planForDates,
  progress,
} from './student-activities.use-case';
import { dayNumber } from '../domain/student-activity-plan';
const CENTER_TIMEZONE = 'Africa/Tunis';
const kinds = ['memorization', 'recent', 'rotating'] as const;
export function countWeek(days: ReturnType<typeof describeDay>[]) {
  const counts = {
    memorization: { completed: 0, expected: 0 },
    recent: { completed: 0, expected: 0 },
    rotating: { completed: 0, expected: 0 },
  };
  for (const day of days) {
    for (const kind of kinds) {
      const assigned =
        kind === 'memorization'
          ? day.memorization !== null
          : day[kind].ranges.length > 0;
      if (!assigned) continue;
      counts[kind].expected++;
      if (day[kind]?.completed) counts[kind].completed++;
    }
  }
  return counts;
}
function studentDays(
  student: MonitoringStudent,
  weekStart: string,
  today: string,
  surahs: SurahRecord[],
  hizbs: HizbBoundaryRecord[],
) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const direction = student.memorization_direction;
  if (!direction) return dates.map((date) => ({ date, activity: null }));
  const eligibleDates = dates.filter(
    (date) => date >= student.started_at && date <= today,
  );
  const plans = planForDates(
    { ...student, memorization_direction: direction },
    eligibleDates,
    surahs,
    hizbs,
  );
  const activities = new Map(
    eligibleDates.map((date, i) => [date, describeDay(date, plans[i], surahs)]),
  );
  return dates.map((date) => ({
    date,
    activity: activities.get(date) ?? null,
  }));
}
@Injectable()
export class TeacherMonitoringUseCase {
  constructor(
    private readonly repository: TeacherMonitoringRepository,
    @Inject(SURAH_REPOSITORY) private readonly surahs: ISurahRepository,
    @Inject(HIZB_BOUNDARY_REPOSITORY)
    private readonly hizbs: IHizbBoundaryRepository,
  ) {}
  async home(teacherId: string, now = new Date()) {
    const today = isoDayOfWeek(localDateInTimezone(now, CENTER_TIMEZONE));
    const rows = await this.repository.groups(teacherId);
    return {
      groups: rows.sort(
        (a, b) =>
          ((a.recitation_day - today + 7) % 7) -
            ((b.recitation_day - today + 7) % 7) ||
          a.name.localeCompare(b.name, 'ar'),
      ),
    };
  }
  async group(teacherId: string, groupId: string, now = new Date()) {
    const { group, students } = await this.repository.group(teacherId, groupId);
    const today = localDateInTimezone(now, CENTER_TIMEZONE);
    const week = reportingWeekContaining(today, group.recitation_day);
    const [surahs, hizbs] = await Promise.all([
      this.surahs.findAll(),
      this.hizbs.findAll(),
    ]);
    return {
      group,
      today,
      week_start: week.weekStart,
      week_end: week.weekEnd,
      students: students
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'))
        .map((s) => ({
          membership_id: s.membership_id,
          full_name: s.full_name,
          counts: countWeek(
            studentDays(s, week.weekStart, today, surahs, hizbs).flatMap((d) =>
              d.activity ? [d.activity] : [],
            ),
          ),
        })),
    };
  }
  async student(
    teacherId: string,
    membershipId: string,
    offset: number,
    now = new Date(),
  ) {
    const student = await this.repository.student(teacherId, membershipId);
    const today = localDateInTimezone(now, CENTER_TIMEZONE);
    const current = reportingWeekContaining(today, student.recitation_day);
    const first = reportingWeekContaining(
      student.started_at,
      student.recitation_day,
    );
    const maxOffset = Math.max(
      0,
      (dayNumber(current.weekStart) - dayNumber(first.weekStart)) / 7,
    );
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > maxOffset)
      throw new UnprocessableEntityException({
        error: 'VALIDATION_ERROR',
        message: 'الأسبوع المحدد غير صالح',
      });
    const weekStart = addDays(current.weekStart, -7 * offset);
    const [surahs, hizbs] = await Promise.all([
      this.surahs.findAll(),
      this.hizbs.findAll(),
    ]);
    return {
      membership_id: student.membership_id,
      full_name: student.full_name,
      group_name: student.group_name,
      today,
      week_start: weekStart,
      week_end: addDays(weekStart, 6),
      week_offset: offset,
      has_previous: offset < maxOffset,
      days: studentDays(student, weekStart, today, surahs, hizbs),
      progress: progress(student, hizbs, today),
    };
  }
}
