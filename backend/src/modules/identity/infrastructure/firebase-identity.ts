import {
  Injectable,
  OnModuleDestroy,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, deleteApp, initializeApp, type App } from 'firebase-admin/app';
import type {
  IFirebaseIdentity,
  VerifiedIdentity,
} from '../domain/firebase-identity.interface';

@Injectable()
export class FirebaseIdentity implements IFirebaseIdentity, OnModuleDestroy {
  private app?: App;

  constructor(private readonly config: ConfigService) {}

  async verify(idToken: string): Promise<VerifiedIdentity> {
    if (!this.app) {
      try {
        const account = JSON.parse(
          this.config.get<string>('FCM_SERVICE_ACCOUNT_JSON') || '',
        ) as { project_id: string; client_email: string; private_key: string };
        this.app = initializeApp(
          {
            credential: cert({
              projectId: account.project_id,
              clientEmail: account.client_email,
              privateKey: account.private_key,
            }),
            projectId: account.project_id,
          },
          'irtaki-auth',
        );
      } catch {
        throw new ServiceUnavailableException(
          'خدمة تسجيل الدخول غير متاحة حالياً',
        );
      }
    }

    try {
      // Load the auth SDK only when authentication is used (the SDK includes
      // ESM-only dependencies and Nest's server build is CommonJS).

      const { getAuth } =
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('firebase-admin/auth') as typeof import('firebase-admin/auth');
      const decoded = await getAuth(this.app).verifyIdToken(idToken, true);
      if (
        decoded.firebase.sign_in_provider !== 'google.com' ||
        !decoded.email_verified ||
        !decoded.email
      ) {
        throw this.unauthorized();
      }
      return { uid: decoded.uid, email: decoded.email };
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException) throw error;
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? error.code
          : null;
      if (
        typeof code === 'string' &&
        [
          'auth/argument-error',
          'auth/invalid-argument',
          'auth/invalid-id-token',
          'auth/id-token-expired',
          'auth/id-token-revoked',
          'auth/user-disabled',
          'auth/user-not-found',
        ].includes(code)
      )
        throw this.unauthorized();
      // Provider outages and IAM misconfiguration are not invalid credentials.
      throw new ServiceUnavailableException(
        'خدمة تسجيل الدخول غير متاحة حالياً',
      );
    }
  }

  private unauthorized(): UnauthorizedException {
    return new UnauthorizedException({
      error: 'TOKEN_EXPIRED',
      message: 'انتهت صلاحية الجلسة أو الرمز غير صالح',
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.app) await deleteApp(this.app);
  }
}
