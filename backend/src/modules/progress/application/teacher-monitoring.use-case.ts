import { attendanceWindow } from '../infrastructure/weekly-attendance';
import type { MonitoringViewer } from '../infrastructure/teacher-monitoring.repository';
import {
  ConflictException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  TeacherMonitoringRepository,
  type AttendanceMark,
  type AttendanceStudent,
  type MonitoringGroup,
} from '../infrastructure/teacher-monitoring.repository';
import {
  SURAH_REPOSITORY,
  type ISurahRepository,
} from '../domain/surah.repository.interface';
import {
  HIZB_BOUNDARY_REPOSITORY,
  type IHizbBoundaryRepository,
} from '../domain/hizb-boundary.repository.interface';
import {
  daysBetween,
  isoDayOfWeek,
  localDateInTimezone,
} from '../../../shared/calendar/local-date';
import { reportingWeekContaining } from '../../../shared/calendar/reporting-week';
import {
  CENTER_TIMEZONE,
  countWeek,
  describeActivityDays,
  progress,
  selectActivityWeek,
  summarizeActivityWeek,
} from './student-activities.use-case';

function groupWeek(
  group: MonitoringGroup,
  students: AttendanceStudent[],
  today: string,
  selection: number | string,
) {
  const firstDay = students.reduce(
    (first, student) =>
      student.started_at < first ? student.started_at : first,
    today,
  );
  const offset =
    typeof selection === 'number'
      ? selection
      : daysBetween(
          selection,
          reportingWeekContaining(today, group.recitation_day).weekStart,
        ) / 7;
  return selectActivityWeek(
    { recitation_day: group.recitation_day, started_at: firstDay },
    today,
    offset,
  );
}

function attendanceView(
  group: MonitoringGroup,
  week: ReturnType<typeof groupWeek>,
  students: AttendanceStudent[],
  marks: AttendanceMark[],
) {
  const presentById = new Map(
    marks.map((mark) => [mark.membership_id, mark.present]),
  );
  return {
    group,
    ...week,
    saved: marks.length > 0,
    students: students
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'))
      .map(({ membership_id, full_name }) => ({
        membership_id,
        full_name,
        present: presentById.get(membership_id) ?? null,
      })),
  };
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
  async group(
    viewer: MonitoringViewer,
    groupId: string,
    offset = 0,
    now = new Date(),
  ) {
    const { group, students } = await this.repository.group(viewer, groupId);
    const today = localDateInTimezone(now, CENTER_TIMEZONE);
    const week = groupWeek(group, students, today, offset);
    const [surahs, hizbs] = await Promise.all([
      this.surahs.findAll(),
      this.hizbs.findAll(),
    ]);
    return {
      group,
      today,
      ...week,
      students: students
        .filter((student) => student.started_at <= week.week_end)
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'))
        .map((s) => ({
          membership_id: s.membership_id,
          full_name: s.full_name,
          counts: countWeek(
            describeActivityDays(s, week.week_start, today, surahs, hizbs),
          ),
        })),
    };
  }
  async attendance(
    viewer: MonitoringViewer,
    groupId: string,
    offset: number,
    now = new Date(),
  ) {
    const today = localDateInTimezone(now, CENTER_TIMEZONE);
    return this.repository.withAttendanceRoster(
      viewer,
      groupId,
      false,
      async (group, roster, manager) => {
        const week = groupWeek(group, roster, today, offset);
        const students = roster.filter(
          (student) =>
            student.started_at <= week.week_end &&
            !student.gaps?.some(
              ([a, b]) => a <= week.week_start && week.week_end < b,
            ),
        );
        const marks = await this.repository.getAttendance(
          manager,
          students.map((student) => student.membership_id),
          week.week_start,
        );
        return attendanceView(group, week, students, marks);
      },
    );
  }
  async saveAttendance(
    teacherId: string,
    groupId: string,
    weekStart: string,
    marks: AttendanceMark[],
  ) {
    return this.repository.withAttendanceRoster(
      teacherId,
      groupId,
      true,
      async (group, roster, manager) => {
        const today = localDateInTimezone(new Date(), CENTER_TIMEZONE);
        const week = groupWeek(group, roster, today, weekStart);
        // Persist against the dated week from the draft even if its relative offset changed.
        if (weekStart !== week.week_start)
          throw new UnprocessableEntityException({
            error: 'VALIDATION_ERROR',
            message: 'الأسبوع المحدد غير صالح',
          });
        const students = roster.filter(
          (student) =>
            student.started_at <= week.week_end &&
            !student.gaps?.some(
              ([a, b]) => a <= week.week_start && week.week_end < b,
            ),
        );
        const submitted = new Set(marks.map((mark) => mark.membership_id));
        if (
          !students.length ||
          marks.length !== students.length ||
          submitted.size !== students.length ||
          students.some((student) => !submitted.has(student.membership_id))
        ) {
          throw new ConflictException({
            error: 'ATTENDANCE_ROSTER_CHANGED',
            message: 'تغيّرت قائمة الطلاب. راجع القائمة ثم أعد الحفظ.',
          });
        }
        await this.repository.saveAttendance(manager, week.week_start, marks);
        return attendanceView(group, week, students, marks);
      },
    );
  }
  async student(
    viewer: MonitoringViewer,
    membershipId: string,
    offset: number,
    now = new Date(),
  ) {
    const student = await this.repository.student(viewer, membershipId);
    const centerToday =
      student.archived_on ?? localDateInTimezone(now, CENTER_TIMEZONE);
    const activityToday =
      student.archived_on ?? localDateInTimezone(now, student.timezone);
    const week = selectActivityWeek(student, centerToday, offset);
    const { earliest, latest } = attendanceWindow(week.week_start);
    const recordedWeek = Object.keys(student.attendance_by_week)
      .filter((date) => date >= earliest && date <= latest)
      .sort()
      .at(-1);
    const [surahs, hizbs] = await Promise.all([
      this.surahs.findAll(),
      this.hizbs.findAll(),
    ]);
    const days = describeActivityDays(
      student,
      week.week_start,
      activityToday,
      surahs,
      hizbs,
    );
    return {
      ...(student.archived_on && { archived_on: student.archived_on }),
      membership_id: student.membership_id,
      full_name: student.full_name,
      group_name: student.group_name,
      timezone: student.timezone,
      today: localDateInTimezone(now, CENTER_TIMEZONE),
      ...week,
      days,
      summary: summarizeActivityWeek(student, days, surahs),
      attendance: recordedWeek
        ? student.attendance_by_week[recordedWeek]
        : null,
      progress: progress(student, hizbs, centerToday),
    };
  }
}
