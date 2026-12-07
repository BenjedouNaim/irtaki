import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  NotFoundException,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../../shared';
import { UserRole } from '../../identity/domain/user-role.enum';
import { TeacherMonitoringUseCase } from '../application/teacher-monitoring.use-case';
interface AuthRequest extends Request {
  user: { id: string };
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
  ) {
    return this.monitoring.group(req.user.id, uuid(id));
  }
  @Get('memberships/:id/activities') student(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Query('week_offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    return this.monitoring.student(req.user.id, uuid(id), offset);
  }
}
