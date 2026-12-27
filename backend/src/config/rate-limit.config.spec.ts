import {
  buildThrottlerOptions,
  DEFAULT_AUTH_RATE_LIMIT,
} from './rate-limit.config';
it.each([DEFAULT_AUTH_RATE_LIMIT, 42])(
  'keeps the auth limit at %i requests per minute',
  (authPerWindow) => {
    expect(buildThrottlerOptions({ authPerWindow })).toMatchObject({
      throttlers: [{ name: 'auth', limit: authPerWindow, ttl: 60000 }],
    });
  },
);
