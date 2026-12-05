import {
  Environment,
  HEALTHCHECKS_PING_URL_KEYS,
  validate,
} from './app.config';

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

  describe('HEALTHCHECKS_PING_URL_* — one per scheduled job (TS §31/§32 Required)', () => {
    const prodConfig = {
      NODE_ENV: Environment.Production,
      FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({
        type: 'service_account',
        project_id: 'test',
        client_email: 'push@test.invalid',
        private_key: 'test-key',
      }),
      PORT: '3000',
      DB_HOST: 'db',
      DB_NAME: 'irtaki',
    };

    const pingUrls = Object.fromEntries(
      HEALTHCHECKS_PING_URL_KEYS.map((key, index) => [
        key,
        `https://hc-ping.com/0000000${index}-0000-0000-0000-000000000000`,
      ]),
    );

    it('covers all five jobs TS §31 enumerates, and only those', () => {
      expect([...HEALTHCHECKS_PING_URL_KEYS]).toEqual([
        'HEALTHCHECKS_PING_URL_WEEKLY_REPORT_FINALIZATION',
        'HEALTHCHECKS_PING_URL_DAILY_REMINDER_EVALUATION',
        'HEALTHCHECKS_PING_URL_AT_RISK_EVALUATION',
        'HEALTHCHECKS_PING_URL_PAYMENT_DUE_SOON_EVALUATION',
        'HEALTHCHECKS_PING_URL_COVERAGE_RECONCILIATION',
      ]);
    });

    it.each([...HEALTHCHECKS_PING_URL_KEYS])(
      'fails fast in production when %s is unset',
      (missing) => {
        const withOneMissing = { ...prodConfig, ...pingUrls };
        delete (withOneMissing as Record<string, unknown>)[missing];
        expect(() => validate(withOneMissing)).toThrow(new RegExp(missing));
      },
    );

    it('boots in production once every ping URL is supplied', () => {
      const result = validate({ ...prodConfig, ...pingUrls });
      expect(result.HEALTHCHECKS_PING_URL_WEEKLY_REPORT_FINALIZATION).toBe(
        pingUrls.HEALTHCHECKS_PING_URL_WEEKLY_REPORT_FINALIZATION,
      );
      expect(result.HEALTHCHECKS_PING_URL_COVERAGE_RECONCILIATION).toBe(
        pingUrls.HEALTHCHECKS_PING_URL_COVERAGE_RECONCILIATION,
      );
    });

    it('allows production without ping URLs only when monitoring is explicitly disabled', () => {
      const result = validate({
        ...prodConfig,
        HEALTHCHECKS_ENABLED: 'false',
      });
      expect(result.HEALTHCHECKS_ENABLED).toBe('false');
      for (const key of HEALTHCHECKS_PING_URL_KEYS) {
        expect(result[key]).toBeUndefined();
      }
    });

    it.each(['true', undefined])(
      'requires production ping URLs when HEALTHCHECKS_ENABLED is %s',
      (enabled) => {
        expect(() =>
          validate({ ...prodConfig, HEALTHCHECKS_ENABLED: enabled }),
        ).toThrow(/HEALTHCHECKS_PING_URL_WEEKLY_REPORT_FINALIZATION/);
      },
    );

    it.each(['0', 'FALSE', 'disabled', ''])(
      'rejects ambiguous monitoring flag %s',
      (enabled) => {
        expect(() =>
          validate({
            ...prodConfig,
            ...pingUrls,
            HEALTHCHECKS_ENABLED: enabled,
          }),
        ).toThrow(/HEALTHCHECKS_ENABLED/);
      },
    );

    it('stays optional outside production (the ping is skipped with a WARN)', () => {
      const result = validate({
        NODE_ENV: Environment.Development,
        DB_NAME: 'irtaki',
      });
      for (const key of HEALTHCHECKS_PING_URL_KEYS) {
        expect(result[key]).toBeUndefined();
      }
    });
  });

  // ISS #145: DB_NAME used to default to 'irtaki', so an environment that never
  // set it — notably `jest --config ./test/jest-e2e.json`, which loads no
  // `.env` — connected to the development database and ran the integration
  // suite's unscoped teardown DELETEs against it. The value must be supplied,
  // in every environment, not just production.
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
