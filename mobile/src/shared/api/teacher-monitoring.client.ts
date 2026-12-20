import { apiClient } from './client';
import type {
  ActivityKind,
  ActivityWeek,
  StudentActivities,
  WeeklyCount,
} from './activities.client';
interface TeacherGroupWeek {
  group: { id: string; name: string; recitation_day: number };
  week_start: string;
  week_end: string;
  week_offset: number;
  has_previous: boolean;
}
export interface TeacherGroupActivity extends TeacherGroupWeek {
  today: string;
  students: {
    membership_id: string;
    full_name: string;
    counts: Record<ActivityKind, WeeklyCount>;
  }[];
}
export interface TeacherAttendance extends TeacherGroupWeek {
  saved: boolean;
  students: {
    membership_id: string;
    full_name: string;
    present: boolean | null;
  }[];
}
export interface SaveTeacherAttendance {
  week_start: string;
  students: { membership_id: string; present: boolean }[];
}
export interface TeacherStudentActivity extends ActivityWeek {
  membership_id: string;
  full_name: string;
  group_name: string;
  progress: StudentActivities['progress'];
}
export const getTeacherGroupActivity = (id: string, offset = 0) =>
  apiClient.get<TeacherGroupActivity>(`/groups/${id}/activities`, {
    params: { week_offset: offset },
  });
export const getTeacherAttendance = (id: string, offset: number) =>
  apiClient.get<TeacherAttendance>(`/groups/${id}/attendance`, {
    params: { week_offset: offset },
  });
export const saveTeacherAttendance = (
  id: string,
  attendance: SaveTeacherAttendance,
) => apiClient.put<TeacherAttendance>(`/groups/${id}/attendance`, attendance);
export const getTeacherStudentActivity = (id: string, offset: number) =>
  apiClient.get<TeacherStudentActivity>(`/memberships/${id}/activities`, {
    params: { week_offset: offset },
  });
