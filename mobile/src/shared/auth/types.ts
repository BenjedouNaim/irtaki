export const SCOPE_LABELS = {
  Male: 'ذكور',
  Female: 'إناث',
  Both: 'الجميع',
} as const;
export type SupervisorScope = keyof typeof SCOPE_LABELS;
export type Role = 'User' | 'Student' | 'Teacher' | 'Supervisor';

export interface UserSession {
  accessToken: string;
  role: Role;
}
