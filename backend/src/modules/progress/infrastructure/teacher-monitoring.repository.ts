import { ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { type StudentActivityContext } from './student-activities.repository';
import type {
  MemorizationDirection,
  OrdinalRange,
} from '../domain/student-activity-plan';

export interface TeacherGroupSummary {
  id: string;
  name: string;
  recitation_day: number;
  student_count: number;
}
export interface MonitoringGroup {
  id: string;
  name: string;
  recitation_day: number;
}
export interface AttendanceStudent {
  membership_id: string;
  full_name: string;
  started_at: string;
}
export interface AttendanceMark {
  membership_id: string;
  present: boolean;
}
export type MonitoringStudent = Omit<
  StudentActivityContext,
  'memorization_direction'
> & {
  memorization_direction: MemorizationDirection | null;
  full_name: string;
  group_id: string;
  group_name: string;
  attendance_by_week: Record<string, boolean>;
};
function parseRanges(value: string): OrdinalRange[] {
  return [...value.matchAll(/\[(\d+),(\d+)\)/g)].map((m) => [
    Number(m[1]),
    Number(m[2]) - 1,
  ]);
}
function denied(): never {
  throw new ForbiddenException({
    error: 'SCOPE_DENIED',
    message: 'ليس لديك صلاحية للوصول إلى هذا المورد',
  });
}
@Injectable()
export class TeacherMonitoringRepository {
  constructor(private readonly db: DataSource) {}
  async groups(teacherId: string): Promise<TeacherGroupSummary[]> {
    return this.db.query<TeacherGroupSummary[]>(
      `SELECT g.id,g.name,g.recitation_day,COUNT(o.membership_id)::int AS student_count
      FROM groups g LEFT JOIN memberships m ON m.group_id=g.id AND m.state='Active'
      LEFT JOIN onboarding_registrations o ON o.membership_id=m.id
      WHERE g.teacher_id=$1 AND g.lifecycle_state='Active' GROUP BY g.id`,
      [teacherId],
    );
  }
  async group(teacherId: string, groupId: string) {
    const group = await this.assignedGroup(this.db.manager, teacherId, groupId);
    const students = await this.contexts(teacherId, groupId, null);
    return { group, students };
  }
  async student(teacherId: string, membershipId: string) {
    const [student] = await this.contexts(teacherId, null, membershipId);
    if (!student) denied();
    return student;
  }
  private async assignedGroup(
    manager: EntityManager,
    teacherId: string,
    groupId: string,
    lock = false,
  ) {
    const [group] = await manager.query<MonitoringGroup[]>(
      `SELECT id,name,recitation_day FROM groups
       WHERE id=$1 AND teacher_id=$2 AND lifecycle_state='Active'
       ${lock ? 'FOR NO KEY UPDATE' : ''}`,
      [groupId, teacherId],
    );
    if (!group) denied();
    return group;
  }
  async withAttendanceRoster<T>(
    teacherId: string,
    groupId: string,
    write: boolean,
    run: (
      group: MonitoringGroup,
      students: AttendanceStudent[],
      manager: EntityManager,
    ) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction(
      write ? 'READ COMMITTED' : 'REPEATABLE READ',
      async (manager) => {
        const group = await this.assignedGroup(
          manager,
          teacherId,
          groupId,
          write,
        );
        const students = await manager.query<AttendanceStudent[]>(
          `SELECT m.id AS membership_id,m.started_at::text,
                COALESCE(u.full_name,concat_ws(' ',o.first_name,o.last_name)) AS full_name
         FROM memberships m JOIN users u ON u.id=m.user_id
         JOIN onboarding_registrations o ON o.membership_id=m.id
         WHERE m.group_id=$1 AND m.state='Active'`,
          [group.id],
        );
        return run(group, students, manager);
      },
    );
  }
  getAttendance(
    manager: EntityManager,
    membershipIds: string[],
    weekStart: string,
  ) {
    return manager.query<AttendanceMark[]>(
      'SELECT membership_id,present FROM student_weekly_attendance WHERE membership_id=ANY($1::uuid[]) AND week_start=$2',
      [membershipIds, weekStart],
    );
  }
  async saveAttendance(
    manager: EntityManager,
    weekStart: string,
    marks: AttendanceMark[],
  ) {
    await manager.query(
      `INSERT INTO student_weekly_attendance (membership_id,week_start,present)
       SELECT membership_id,$1::date,present
       FROM unnest($2::uuid[],$3::boolean[]) AS marked(membership_id,present)
       ON CONFLICT (membership_id,week_start) DO UPDATE SET present=EXCLUDED.present`,
      [
        weekStart,
        marks.map((mark) => mark.membership_id),
        marks.map((mark) => mark.present),
      ],
    );
  }
  private async contexts(
    teacherId: string,
    groupId: string | null,
    membershipId: string | null,
  ): Promise<MonitoringStudent[]> {
    // Scope is enforced in the data read itself, including assignment changes.
    // A single SQL snapshot keeps the baseline and activity history consistent.
    const rows = await this.db.query<
      Array<
        Omit<MonitoringStudent, 'old' | 'baseline'> & {
          old_coverage: string;
          program_coverage: string;
        }
      >
    >(
      `SELECT m.id AS membership_id,m.started_at::text,u.timezone,COALESCE(u.full_name,concat_ws(' ',o.first_name,o.last_name)) AS full_name,g.id AS group_id,g.name AS group_name,g.recitation_day,
      o.memorization_direction,o.old_coverage::text,o.program_coverage::text,
      CASE WHEN $3::uuid IS NOT NULL THEN COALESCE((
        SELECT jsonb_object_agg(w.week_start::text,w.present) FROM student_weekly_attendance w WHERE w.membership_id=m.id
      ),'{}'::jsonb) ELSE '{}'::jsonb END AS attendance_by_week,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('day',a.activity_date::text,'memo_start',a.memo_start,'memo_end',a.memo_end,'memo_done',a.memo_done,'memo_timing',a.memo_timing,'repetition_timing',a.repetition_timing,'tafsir_done',a.tafsir_done,'recent_done',a.recent_done,'rotating_done',a.rotating_done) ORDER BY a.activity_date) FROM student_daily_activities a WHERE a.membership_id=m.id),'[]'::jsonb) AS activities
      FROM memberships m JOIN users u ON u.id=m.user_id JOIN groups g ON g.id=m.group_id JOIN onboarding_registrations o ON o.membership_id=m.id
      WHERE g.teacher_id=$1 AND g.lifecycle_state='Active' AND m.state='Active' AND ($2::uuid IS NULL OR g.id=$2) AND ($3::uuid IS NULL OR m.id=$3)`,
      [teacherId, groupId, membershipId],
    );
    return rows.map((r) => ({
      ...r,
      old: parseRanges(r.old_coverage),
      baseline: parseRanges(r.program_coverage),
    }));
  }
}
