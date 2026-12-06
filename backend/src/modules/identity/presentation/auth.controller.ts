import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public, RateLimitGuard } from '../../../shared';
import { JOIN_REQUEST_THROTTLER } from '../../../config/rate-limit.config';
import { GoogleSignInDto } from '../application/google-sign-in/google-sign-in.dto';
import { GoogleSignInUseCase } from '../application/google-sign-in/google-sign-in.use-case';
import { MeResponseDto } from '../application/me/me-response.dto';

@UseGuards(RateLimitGuard)
@SkipThrottle({ [JOIN_REQUEST_THROTTLER]: true })
@Controller('auth')
export class AuthController {
  constructor(private readonly signIn: GoogleSignInUseCase) {}

  @Public()
  @Post('google')
  @HttpCode(HttpStatus.OK)
  async google(@Body() dto: GoogleSignInDto): Promise<MeResponseDto> {
    return this.signIn.execute(dto);
  }
}
