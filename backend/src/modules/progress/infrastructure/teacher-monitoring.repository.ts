import { ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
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
export type MonitoringStudent = Omit<
  StudentActivityContext,
  'memorization_direction'
> & {
  memorization_direction: MemorizationDirection | null;
  full_name: string;
  group_id: string;
  group_name: string;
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
    const [group] = await this.db.query<MonitoringGroup[]>(
      `SELECT id,name,recitation_day FROM groups WHERE id=$1 AND teacher_id=$2 AND lifecycle_state='Active'`,
      [groupId, teacherId],
    );
    if (!group) denied();
    const students = await this.contexts(teacherId, groupId, null);
    return { group, students };
  }
  async student(teacherId: string, membershipId: string) {
    const [student] = await this.contexts(teacherId, null, membershipId);
    if (!student) denied();
    return student;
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
      COALESCE((SELECT jsonb_agg(jsonb_build_object('day',a.activity_date::text,'memo_start',a.memo_start,'memo_end',a.memo_end,'memo_done',a.memo_done,'recent_done',a.recent_done,'rotating_done',a.rotating_done) ORDER BY a.activity_date) FROM student_daily_activities a WHERE a.membership_id=m.id),'[]'::jsonb) AS activities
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
