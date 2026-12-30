import {
  Body,
  Controller,
  Get,
  Param,
  Query,
  Req,
  NotFoundException,
  DefaultValuePipe,
  ParseIntPipe,
  Put,
  Patch,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsISO8601,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';
import type { Request } from 'express';
import { Roles } from '../../../shared';
import {
  UserRole,
  type SupervisorScope,
} from '../../identity/domain/user-role.enum';
import { StudentActivitiesUseCase } from '../application/student-activities.use-case';
import { CorrectionDto } from './student-activities.controller';
import { TeacherMonitoringUseCase } from '../application/teacher-monitoring.use-case';
interface AuthRequest extends Request {
  user: { id: string; role: UserRole; supervisorScope?: SupervisorScope };
}
function viewer(req: AuthRequest) {
  if (req.user.role !== UserRole.Supervisor) return req.user.id;
  if (!req.user.supervisorScope) throw new NotFoundException();
  return { scope: req.user.supervisorScope };
}
class AttendanceMarkDto {
  @IsUUID()
  membership_id!: string;

  @IsBoolean()
  present!: boolean;
}
class SaveAttendanceDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  week_start!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => AttendanceMarkDto)
  students!: AttendanceMarkDto[];
}
function uuid(id: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw new NotFoundException({
      error: 'NOT_FOUND',
      message: 'المورد المطلوب غير موجود',
    });
  return id;
}
@Controller()
@Roles(UserRole.Teacher, UserRole.Supervisor)
export class TeacherMonitoringController {
  constructor(
    private readonly monitoring: TeacherMonitoringUseCase,
    private readonly activities: StudentActivitiesUseCase,
  ) {}
  private target(req: AuthRequest, id: string) {
    const supervisor = viewer(req);
    if (typeof supervisor === 'string') throw new NotFoundException();
    return { ...supervisor, membershipId: uuid(id) };
  }
  @Roles(UserRole.Supervisor)
  @Get('memberships/:id/activities/coverage')
  coverage(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Query('date') date?: string,
  ) {
    return this.activities.supervisedCoverage(this.target(req, id), date);
  }
  @Roles(UserRole.Supervisor)
  @Patch('memberships/:id/activities/coverage')
  correctCoverage(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: CorrectionDto,
  ) {
    return this.activities.correct(this.target(req, id), dto);
  }
  @Get('groups/:id/activities') group(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Query('week_offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    return this.monitoring.group(viewer(req), uuid(id), offset);
  }
  @Get('groups/:id/attendance') attendance(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Query('week_offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    return this.monitoring.attendance(viewer(req), uuid(id), offset);
  }
  @Roles(UserRole.Teacher)
  @Put('groups/:id/attendance')
  saveAttendance(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: SaveAttendanceDto,
  ) {
    return this.monitoring.saveAttendance(
      req.user.id,
      uuid(id),
      dto.week_start,
      dto.students,
    );
  }
  @Get('memberships/:id/activities') student(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Query('week_offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    return this.monitoring.student(viewer(req), uuid(id), offset);
  }
}
