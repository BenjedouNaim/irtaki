import { Environment, validate } from './app.config';

describe('AppConfig Environment Validation', () => {
  it.each([
    'PRIVATE_INVALID_JSON',
    '{}',
    '{"type":"service_account","private_key":"PRIVATE_KEY"}',
  ])(
    'rejects malformed FCM configuration without revealing its value',
    (credentials) => {
      let message = '';
      try {
        validate({
          NODE_ENV: Environment.Development,
          DB_NAME: 'irtaki',
          FCM_SERVICE_ACCOUNT_JSON: credentials,
        });
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toContain('FCM_SERVICE_ACCOUNT_JSON');
      expect(message).not.toContain('PRIVATE');
    },
  );

  it('requires FCM credentials in production even if job monitoring is disabled', () => {
    expect(() =>
      validate({
        NODE_ENV: Environment.Production,
        DB_NAME: 'irtaki',

        HEALTHCHECKS_ENABLED: 'false',
      }),
    ).toThrow(/FCM_SERVICE_ACCOUNT_JSON/);
  });
  it('validates a valid development environment configuration', () => {
    const validConfig = {
      NODE_ENV: Environment.Development,
      PORT: '3000',
      DB_HOST: 'localhost',
      DB_PORT: '5432',
      DB_NAME: 'irtaki',
      DB_USER: 'irtaki',
      DB_PASS: 'irtaki',
    };

    const result = validate(validConfig);
    expect(result.NODE_ENV).toBe(Environment.Development);
    expect(result.PORT).toBe(3000);
  });

  it('fails if PORT is not a number or outside valid range', () => {
    const invalidConfig = {
      PORT: '999999',
    };

    expect(() => validate(invalidConfig)).toThrow(
      /Environment validation failed/,
    );
  });

  it('fails in production mode if required production keys are missing', () => {
    const prodConfigMissingSecrets = {
      NODE_ENV: Environment.Production,
      PORT: '3000',
      DB_HOST: 'localhost',
      // Supplied so this case reaches the production-specific block; a missing
      // DB_NAME is rejected earlier, by the field validators, and is covered by
      // its own tests below.
      DB_NAME: 'irtaki',
    };

    expect(() => validate(prodConfigMissingSecrets)).toThrow(
      /Production environment validation failed/,
    );
  });

  describe('DB_NAME', () => {
    it('refuses to validate when absent, rather than defaulting to a database name', () => {
      expect(() => validate({ NODE_ENV: Environment.Development })).toThrow(
        /DB_NAME/,
      );
    });

    it('refuses an empty or whitespace-only value', () => {
      expect(() =>
        validate({ NODE_ENV: Environment.Development, DB_NAME: '   ' }),
      ).toThrow(/DB_NAME/);
    });

    it('accepts an explicitly supplied name', () => {
      const result = validate({
        NODE_ENV: Environment.Development,
        DB_NAME: 'irtaki_test',
      });
      expect(result.DB_NAME).toBe('irtaki_test');
    });
  });
});
