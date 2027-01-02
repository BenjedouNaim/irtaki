import { IsIn, IsOptional, IsString } from 'class-validator';
import { UserRole } from '../../domain/user-role.enum';

/** The directory and completed registration queue share cursor pagination. */
export class ListUsersQueryDto {
  @IsOptional()
  @IsIn(Object.values(UserRole), {
    message: 'الدور المحدد غير صالح',
  })
  role?: UserRole;
  @IsOptional() @IsIn(['requests', 'assigned', 'archived']) view?:
    'requests' | 'assigned' | 'archived';
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsIn(['Male', 'Female']) gender?: 'Male' | 'Female';

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  limit?: string | number;
}
