import { apiClient } from './client';
import type { ActivityKind, StudentActivities } from './activities.client';
export type DayActivity = Pick<
  StudentActivities,
  'date' | 'recitation' | 'memorization' | 'recent' | 'rotating'
>;
export type WeeklyCount = { completed: number; expected: number };
export interface TeacherGroupActivity {
  group: { id: string; name: string; recitation_day: number };
  today: string;
  week_start: string;
  week_end: string;
  students: {
    membership_id: string;
    full_name: string;
    counts: Record<ActivityKind, WeeklyCount>;
  }[];
}
export interface TeacherStudentActivity {
  membership_id: string;
  full_name: string;
  group_name: string;
  today: string;
  week_start: string;
  week_end: string;
  week_offset: number;
  has_previous: boolean;
  days: { date: string; activity: DayActivity | null }[];
  progress: StudentActivities['progress'];
}
export const getTeacherGroupActivity = (id: string) =>
  apiClient.get<TeacherGroupActivity>(`/groups/${id}/activities`);
export const getTeacherStudentActivity = (id: string, offset: number) =>
  apiClient.get<TeacherStudentActivity>(`/memberships/${id}/activities`, {
    params: { week_offset: offset },
  });
