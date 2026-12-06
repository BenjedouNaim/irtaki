import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CheckOnboardingPhoneDto {
  @IsString()
  @Matches(/^\+[1-9]\d{1,14}$/)
  phone_number!: string;
}

class OnboardingAyahPositionDto {
  @IsInt()
  @Min(1)
  @Max(114)
  surah!: number;

  @IsInt()
  @Min(1)
  ayah!: number;
}

export class OnboardingIntervalDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => OnboardingAyahPositionDto)
  from!: OnboardingAyahPositionDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => OnboardingAyahPositionDto)
  to!: OnboardingAyahPositionDto;
}

export class CompleteOnboardingDto extends CheckOnboardingPhoneDto {
  @IsBoolean()
  existing_student!: boolean;

  @IsIn(['forward', 'reverse'])
  memorization_direction!: 'forward' | 'reverse';

  @IsString()
  @Length(1, 80)
  first_name!: string;

  @IsString()
  @Length(1, 80)
  last_name!: string;

  @IsIn(['Male', 'Female'])
  gender!: 'Male' | 'Female';

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  birth_date!: string;

  @IsString()
  @Length(1, 160)
  occupation!: string;

  @IsString()
  @Matches(/^[A-Z]{2}$/)
  country_code!: string;

  @IsString()
  @Length(1, 160)
  city!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OnboardingIntervalDto)
  old_coverage!: OnboardingIntervalDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OnboardingIntervalDto)
  program_coverage!: OnboardingIntervalDto[];
}

export interface OnboardingStatusDto {
  completed: boolean;
}

export interface CompleteOnboardingResponseDto {
  role: 'User' | 'Student';
}

export class PreviewMemorizationDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OnboardingIntervalDto)
  old_coverage!: OnboardingIntervalDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OnboardingIntervalDto)
  program_coverage!: OnboardingIntervalDto[];
}
