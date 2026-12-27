import { apiClient } from './client';
export interface TeacherGroupDto {
  id: string;
  name: string;
  recitation_day: number;
  student_count: number;
}

/** SCR-22 — one card per assigned group and nothing else. */
export interface TeacherDashboardDto {
  groups: TeacherGroupDto[];
}

/** SCR-26 — "deliberately thin", three counts. */
export interface AdminDashboardDto {
  group_count: number;
  staff_count: number;
  student_count: number;
}

export type DashboardDto = TeacherDashboardDto | AdminDashboardDto;
/** APIS §9.1 single-resource envelope. */
export interface DashboardResponse {
  data: DashboardDto;
}

/**
 * Reads the caller's own role-appropriate home payload and unwraps the
 * APIS §9.1 envelope. The server keys the response off the session's role,
 * so the caller never asks for an arm — it receives its own.
 */
export async function getMyDashboard(): Promise<DashboardDto> {
  const response = await apiClient.get<DashboardResponse>('/me/dashboard');
  return response.data;
}
