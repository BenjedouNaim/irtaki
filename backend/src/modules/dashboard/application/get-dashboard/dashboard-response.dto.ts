export interface TeacherGroupDto {
  id: string;
  name: string;
  recitation_day: number;
  student_count: number;
}

/** `Teacher` — `{ groups }` and nothing else. */
export interface TeacherDashboardDto {
  groups: TeacherGroupDto[];
}

/** `Supervisor` — "deliberately thin", four counts only. */
export interface AdminDashboardDto {
  group_count: number;
  staff_count: number;
  student_count: number;
}

/** API-009's `oneOf`, selected by the caller's own role. */
export type DashboardDto = AdminDashboardDto | TeacherDashboardDto;
export interface DashboardResponseDto {
  data: DashboardDto;
}
