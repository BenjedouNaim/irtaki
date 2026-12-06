import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import {
  IsBoolean,
  IsIn,
  IsInt,
  ValidateIf,
  Matches,
  Min,
} from 'class-validator';
import { Request } from 'express';
import { Roles } from '../../../shared';
import { UserRole } from '../../identity/domain/user-role.enum';
import { StudentActivitiesUseCase } from '../application/student-activities.use-case';
class ActivityChangeDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsIn(['memorization', 'recent', 'rotating']) activity!:
    'memorization' | 'recent' | 'rotating';
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  completed?: boolean;
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(1)
  end_ayah?: number;
}
interface AuthRequest extends Request {
  user: { id: string };
}
@Controller('me/activities')
@Roles(UserRole.Student)
export class StudentActivitiesController {
  constructor(private readonly activities: StudentActivitiesUseCase) {}
  @Get() get(@Req() req: AuthRequest) {
    return this.activities.execute(req.user.id);
  }
  @Patch() change(@Req() req: AuthRequest, @Body() dto: ActivityChangeDto) {
    return this.activities.execute(req.user.id, dto);
  }
}
