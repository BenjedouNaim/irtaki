import { IsIn, ValidateIf } from 'class-validator';
import {
  PROMOTION_TARGET_ROLES,
  SUPERVISOR_SCOPES,
  UserRole,
  type PromotionTargetRole,
  type SupervisorScope,
} from '../../domain/user-role.enum';

export class PromoteRoleDto {
  @IsIn(PROMOTION_TARGET_ROLES, { message: 'الدور المحدد غير صالح للترقية' })
  role!: PromotionTargetRole;

  @ValidateIf(
    (dto: PromoteRoleDto) =>
      dto.role === UserRole.Supervisor || dto.supervisor_scope !== undefined,
  )
  @IsIn(SUPERVISOR_SCOPES, { message: 'اختر نطاق الإشراف' })
  supervisor_scope?: SupervisorScope;
}
