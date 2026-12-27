export enum UserRole {
  Supervisor = 'Supervisor',
  User = 'User',
  Student = 'Student',
  Teacher = 'Teacher',
}

export const SUPERVISOR_SCOPES = ['Male', 'Female', 'Both'] as const;
export type SupervisorScope = (typeof SUPERVISOR_SCOPES)[number];
export type PromotionTargetRole = UserRole.Teacher | UserRole.Supervisor;
export const PROMOTION_TARGET_ROLES: PromotionTargetRole[] = [
  UserRole.Teacher,
  UserRole.Supervisor,
];
