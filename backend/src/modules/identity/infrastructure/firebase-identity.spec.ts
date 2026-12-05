import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FirebaseIdentity } from './firebase-identity';

const mockVerifyIdToken = jest.fn();
jest.mock('firebase-admin/app', () => ({
  initializeApp: jest.fn().mockReturnValue({ name: 'test-firebase' }),
  cert: jest.fn(),
  deleteApp: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('firebase-admin/auth', () => ({
  getAuth: jest.fn(() => ({ verifyIdToken: mockVerifyIdToken })),
}));

describe('FirebaseIdentity', () => {
  const config = new ConfigService({
    FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({
      project_id: 'test-project',
      client_email: 'test@example.com',
      private_key: 'test-key',
    }),
  });
  let verifier: FirebaseIdentity;
  beforeEach(() => {
    jest.clearAllMocks();
    verifier = new FirebaseIdentity(config);
    mockVerifyIdToken.mockResolvedValue({
      uid: 'firebase-uid',
      email: 'user@example.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    });
  });
  afterEach(async () => verifier.onModuleDestroy());

  it('verifies the Firebase ID token and checks revocation', async () => {
    expect(await verifier.verify('firebase-token')).toEqual({
      uid: 'firebase-uid',
      email: 'user@example.com',
    });
    expect(mockVerifyIdToken).toHaveBeenCalledWith('firebase-token', true);
  });

  it.each(['password', 'anonymous', 'apple.com'])(
    'rejects the %s sign-in provider',
    async (provider) => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'firebase-uid',
        email: 'user@example.com',
        email_verified: true,
        firebase: { sign_in_provider: provider },
      });
      await expect(verifier.verify('firebase-token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    },
  );

  it('rejects unverified email identities', async () => {
    mockVerifyIdToken.mockResolvedValue({
      uid: 'firebase-uid',
      email: 'user@example.com',
      email_verified: false,
      firebase: { sign_in_provider: 'google.com' },
    });
    await expect(verifier.verify('firebase-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it.each([
    'auth/id-token-expired',
    'auth/id-token-revoked',
    'auth/argument-error',
    'auth/user-disabled',
  ])('rejects Firebase authentication failures (%s)', async (code) => {
    mockVerifyIdToken.mockRejectedValue({ code });
    await expect(verifier.verify('firebase-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('distinguishes unavailable provider from invalid credentials', async () => {
    mockVerifyIdToken.mockRejectedValue({
      code: 'auth/insufficient-permission',
    });
    await expect(verifier.verify('firebase-token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
