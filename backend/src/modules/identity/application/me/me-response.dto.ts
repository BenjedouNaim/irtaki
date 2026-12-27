import type { SupervisorScope } from '../../domain/user-role.enum';
import { UserRole } from '../../domain/user-role.enum';

export interface MeResponseDto {
  id: string;
  role: UserRole;
  supervisor_scope?: SupervisorScope;
  email: string;
  full_name: string | null;
  gender: 'Male' | 'Female' | null;
  timezone: string;
}
