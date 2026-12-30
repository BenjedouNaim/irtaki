import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Patch,
  Query,
  Req,
} from '@nestjs/common';
import {
  IsArray,
  ArrayMaxSize,
  IsString,
  MaxLength,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsObject,
  ValidateNested,
  IsInt,
  ValidateIf,
  Matches,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { REQUIRED_REPETITIONS } from '../domain/session-timing';
import { Request } from 'express';
import { Roles } from '../../../shared';
import { UserRole } from '../../identity/domain/user-role.enum';
import {
  STUDENT_ACTIVITY_KINDS,
  StudentActivitiesUseCase,
  type ActivityChange,
} from '../application/student-activities.use-case';
class IntervalDto {
  @IsInt() start_ordinal!: number;
  @IsInt() end_ordinal!: number;
}
export class CorrectionDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['forward', 'reverse'])
  memorization_direction?: 'forward' | 'reverse';
  @ValidateIf((_object, value) => value !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;
  @IsString() @MaxLength(160) revision!: string;
  @IsArray()
  @ArrayMaxSize(3107)
  @ValidateNested({ each: true })
  @Type(() => IntervalDto)
  old!: IntervalDto[];
  @IsArray()
  @ArrayMaxSize(3107)
  @ValidateNested({ each: true })
  @Type(() => IntervalDto)
  program!: IntervalDto[];
}
class SessionTimingDto {
  @IsISO8601({ strict: true })
  started_at!: string;

  @IsISO8601({ strict: true })
  ended_at!: string;

  @IsInt()
  @Min(0)
  duration_seconds!: number;
}

class ActivityChangeDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsIn(STUDENT_ACTIVITY_KINDS) activity!: ActivityChange['activity'];
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  completed?: boolean;
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(1)
  end_ayah?: number;
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(1)
  surah?: number;
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(1)
  start_ayah?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => SessionTimingDto)
  timing?: SessionTimingDto;

  @ValidateIf((_object, value) => value !== undefined)
  @IsIn([REQUIRED_REPETITIONS])
  repetitions?: number;
}
interface AuthRequest extends Request {
  user: { id: string };
}
@Controller('me/activities')
@Roles(UserRole.Student)
export class StudentActivitiesController {
  constructor(private readonly activities: StudentActivitiesUseCase) {}
  @Get() get(@Req() req: AuthRequest, @Query('date') date?: string) {
    return this.activities.execute(req.user.id, undefined, new Date(), date);
  }
  @Get('history') history(
    @Req() req: AuthRequest,
    @Query('week_offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    return this.activities.history(req.user.id, offset);
  }
  @Patch('coverage') correct(
    @Req() req: AuthRequest,
    @Body() dto: CorrectionDto,
  ) {
    return this.activities.correct(req.user.id, dto);
  }
  @Patch() change(@Req() req: AuthRequest, @Body() dto: ActivityChangeDto) {
    return this.activities.execute(req.user.id, dto);
  }
}
