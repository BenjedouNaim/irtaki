import type { EntityManager } from 'typeorm';
import { addDays } from '../../../shared/calendar/local-date';

// The recorded recitation day is week_start + 6. A transfer may change
// the weekday. Keep the original row and prefer an exact destination-week
// mark over an earlier recitation falling inside the same displayed week.
export function attendanceWindow(weekStart: string) {
  return { earliest: addDays(weekStart, -6), latest: weekStart };
}

export function readWeeklyAttendance(
  manager: EntityManager,
  membershipIds: string[],
  weekStart: string,
) {
  const { earliest, latest } = attendanceWindow(weekStart);
  return manager.query<{ membership_id: string; present: boolean }[]>(
    `SELECT DISTINCT ON (membership_id) membership_id, present
       FROM student_weekly_attendance
      WHERE membership_id = ANY($1::uuid[]) AND week_start BETWEEN $2 AND $3
      ORDER BY membership_id, week_start DESC`,
    [membershipIds, earliest, latest],
  );
}
