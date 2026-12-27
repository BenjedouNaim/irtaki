import { ThrottlerModuleOptions, seconds } from '@nestjs/throttler';

export const RATE_LIMIT_WINDOW_SECONDS = 60;

/** `/auth/*` — requests per {@link RATE_LIMIT_WINDOW_SECONDS} per client IP. */
export const DEFAULT_AUTH_RATE_LIMIT = 10;

/** Named throttler for `/auth/*`. */
export const AUTH_THROTTLER = 'auth';

export interface RateLimitSettings {
  authPerWindow: number;
}

export const DEFAULT_RATE_LIMITS: RateLimitSettings = {
  authPerWindow: DEFAULT_AUTH_RATE_LIMIT,
};

export function buildThrottlerOptions(
  settings: RateLimitSettings = DEFAULT_RATE_LIMITS,
): ThrottlerModuleOptions {
  return {
    /**
     * One budget per (scope, tracker) pair. The library's default key
     * includes the controller and handler names, which would give every
     * `/auth/*` route its own separate budget — an attacker rotating
     * between `login`, `register`, `refresh` and `password-reset/*` would
     * then get six times the allowance. APIS §9.8 scopes the limit to
     * `/auth/*` as a whole, so the handler is deliberately left out of the
     * key.
     */
    generateKey: (_context, tracker, throttlerName) =>
      `${throttlerName}:${tracker}`,
    throttlers: [
      {
        name: AUTH_THROTTLER,
        ttl: seconds(RATE_LIMIT_WINDOW_SECONDS),
        limit: settings.authPerWindow,
      },
    ],
  };
}
