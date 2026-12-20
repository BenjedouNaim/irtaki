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
import { UserRole } from '../../identity/domain/user-role.enum';
import { TeacherMonitoringUseCase } from '../application/teacher-monitoring.use-case';
interface AuthRequest extends Request {
  user: { id: string };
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
@Roles(UserRole.Teacher)
export class TeacherMonitoringController {
  constructor(private readonly monitoring: TeacherMonitoringUseCase) {}
  @Get('groups/:id/activities') group(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Query('week_offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    return this.monitoring.group(req.user.id, uuid(id), offset);
  }
  @Get('groups/:id/attendance') attendance(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Query('week_offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    return this.monitoring.attendance(req.user.id, uuid(id), offset);
  }
  @Put('groups/:id/attendance') saveAttendance(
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
    return this.monitoring.student(req.user.id, uuid(id), offset);
  }
}
