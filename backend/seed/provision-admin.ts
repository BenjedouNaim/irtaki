import 'reflect-metadata';
import { uuidv7 } from 'uuidv7';
import { cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { AppDataSource } from '../src/database/data-source';

/**
 * Installation-only operation. The operator supplies the UID copied from
 * Firebase Authentication after the intended administrator signs in with Google.
 * Bootstrap only the first supervisor using the verified Firebase UID.
 */
async function main() {
  const uid = process.argv[2]?.trim();
  if (!uid || !process.env.FCM_SERVICE_ACCOUNT_JSON) {
    throw new Error(
      'Supply the intended Supervisor Firebase UID and Firebase service-account configuration.',
    );
  }
  const account = JSON.parse(process.env.FCM_SERVICE_ACCOUNT_JSON) as {
    project_id: string;
    client_email: string;
    private_key: string;
  };
  const app = initializeApp(
    {
      credential: cert({
        projectId: account.project_id,
        clientEmail: account.client_email,
        privateKey: account.private_key,
      }),
    },
    'irtaki-admin-provision',
  );
  try {
    const identity = await getAuth(app).getUser(uid);
    if (
      identity.disabled ||
      !identity.email ||
      !identity.emailVerified ||
      !identity.providerData.some(
        (provider) => provider.providerId === 'google.com',
      )
    ) {
      throw new Error(
        'The chosen identity must be an enabled, verified Google account.',
      );
    }
    await AppDataSource.initialize();
    await AppDataSource.transaction(async (manager) => {
      // Serialize first-time setup against concurrent grants.
      await manager.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
      const supervisors = await manager.query<
        { firebase_uid: string; supervisor_scope: string }[]
      >(
        'SELECT firebase_uid, supervisor_scope FROM users WHERE supervisor_scope IS NOT NULL',
      );
      if (supervisors.length) {
        if (
          supervisors.some(
            (s) => s.firebase_uid === uid && s.supervisor_scope === 'Both',
          )
        )
          return;
        throw new Error(
          'A supervisor already exists; refusing to reassign or create another.',
        );
      }
      const existing = await manager.query<{ id: string; role: string }[]>(
        'SELECT id, role FROM users WHERE firebase_uid = $1',
        [uid],
      );
      if (existing.length) {
        if (existing[0].role !== 'User')
          throw new Error(
            'Supervisor must be provisioned at installation, before enrollment or staff assignment.',
          );
        await manager.query(
          "UPDATE users SET role = 'Supervisor', supervisor_scope = 'Both', updated_at = now() WHERE id = $1 AND role = 'User'",
          [existing[0].id],
        );
      } else {
        await manager.query(
          "INSERT INTO users (id, firebase_uid, email, role, supervisor_scope, timezone) VALUES ($1, $2, $3, 'Supervisor', 'Both', $4)",
          [
            uuidv7(),
            uid,
            identity.email!.toLowerCase().trim(),
            process.env.CENTER_TIMEZONE || 'Africa/Tunis',
          ],
        );
      }
    });
    console.log('Initial supervisor provisioned.');
  } finally {
    if (AppDataSource.isInitialized) await AppDataSource.destroy();
    await deleteApp(app);
  }
}

void main().catch(() => {
  // Neither provider responses nor database credentials should appear in logs.
  console.error(
    'Supervisor provisioning failed. Confirm the Firebase UID, service-account permissions, and that no different Supervisor exists.',
  );
  process.exitCode = 1;
});
