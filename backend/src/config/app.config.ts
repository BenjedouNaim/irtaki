import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  Max,
  validateSync,
} from 'class-validator';
import { DEFAULT_AUTH_RATE_LIMIT } from './rate-limit.config';

export enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @IsNumber()
  @Min(1024)
  @Max(65535)
  @IsOptional()
  PORT: number = 3000;

  @IsString()
  @IsOptional()
  DATABASE_URL?: string;

  @IsString()
  @IsOptional()
  DB_HOST?: string = '127.0.0.1';

  @IsNumber()
  @IsOptional()
  DB_PORT?: number = 5432;

  /**
   * Required, and deliberately without a default (ISS #145). `DB_USER` and
   * `DB_PASS` may default because a wrong credential fails to connect; a wrong
   * database name connects and writes to the wrong database. The integration
   * suite's teardown helpers issue unscoped `DELETE`s, so the default that used
   * to sit here pointed them at a working database.
   */
  @IsString()
  @Matches(/\S/, {
    message: 'DB_NAME is required and must not be blank (no default)',
  })
  DB_NAME!: string;

  @IsString()
  @IsOptional()
  DB_USER?: string = 'irtaki';

  @IsString()
  @IsOptional()
  DB_PASS?: string = 'irtaki';

  @IsString()
  @IsOptional()
  FCM_SERVICE_ACCOUNT_JSON?: string;

  @IsString()
  @IsOptional()
  CENTER_TIMEZONE: string = 'Africa/Tunis';

  @IsNumber()
  @Min(1)
  @IsOptional()
  RATE_LIMIT_AUTH_PER_MINUTE: number = DEFAULT_AUTH_RATE_LIMIT;
}

/**
 * Validates environment configuration at boot time (TS §32).
 * Fails fast before the server starts accepting HTTP traffic.
 */
export function validate(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  const pushCredentials = validatedConfig.FCM_SERVICE_ACCOUNT_JSON?.trim();
  if (pushCredentials) {
    try {
      const account: unknown = JSON.parse(pushCredentials);
      if (
        typeof account !== 'object' ||
        account === null ||
        !('type' in account) ||
        account.type !== 'service_account' ||
        !['project_id', 'client_email', 'private_key'].every(
          (key) =>
            key in account &&
            typeof (account as Record<string, unknown>)[key] === 'string' &&
            (account as Record<string, string>)[key].trim().length > 0,
        )
      ) {
        throw new Error('invalid service account');
      }
    } catch {
      // Never attach the parser error or source value: this contains a private key.
      throw new Error(
        '[ConfigModule] FCM_SERVICE_ACCOUNT_JSON must be a service-account JSON with project_id, client_email and private_key',
      );
    }
  }

  if (errors.length > 0) {
    const errorMessages = errors.map((err) => {
      const constraints = err.constraints
        ? Object.values(err.constraints).join(', ')
        : 'invalid';
      return ` - ${err.property}: ${constraints}`;
    });
    throw new Error(
      `\n[ConfigModule] Environment validation failed:\n${errorMessages.join('\n')}\n`,
    );
  }

  // In production, enforce that critical secrets and parameters are explicitly supplied
  if (validatedConfig.NODE_ENV === Environment.Production) {
    const missingProdKeys: string[] = [];
    if (!pushCredentials) {
      missingProdKeys.push(
        'FCM_SERVICE_ACCOUNT_JSON (direct FCM credentials required)',
      );
    }
    if (!validatedConfig.DATABASE_URL && !validatedConfig.DB_HOST) {
      missingProdKeys.push('DATABASE_URL or DB_HOST');
    }
    if (missingProdKeys.length > 0) {
      throw new Error(
        `\n[ConfigModule] Production environment validation failed. Missing required production keys:\n${missingProdKeys.map((k) => ` - ${k}`).join('\n')}\n`,
      );
    }
  }

  return validatedConfig;
}
