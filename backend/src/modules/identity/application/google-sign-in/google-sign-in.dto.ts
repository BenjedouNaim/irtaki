import { IsOptional, IsString, IsNotEmpty } from 'class-validator';

export class GoogleSignInDto {
  @IsString()
  @IsNotEmpty()
  id_token!: string;

  @IsString()
  @IsOptional()
  timezone?: string;
}
