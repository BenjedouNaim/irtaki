import { MigrationInterface, QueryRunner } from 'typeorm';

/** Fresh-start cutover: never silently remove existing accounts or their business data. */
export class UseFirebaseIdentity1723820102000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query(
      'SELECT EXISTS (SELECT 1 FROM users) AS populated',
    );
    if (rows[0].populated) {
      throw new Error(
        'Firebase cutover requires an empty users table. Provision a fresh database; existing accounts were not migrated or deleted.',
      );
    }
    await queryRunner.query(
      'ALTER TABLE "users" ADD COLUMN "firebase_uid" VARCHAR',
    );
    await queryRunner.query(
      'ALTER TABLE "users" ALTER COLUMN "firebase_uid" SET NOT NULL',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX "uq_users_firebase_uid" ON "users" ("firebase_uid")',
    );
    await queryRunner.query('DROP TABLE "auth_tokens"');
    await queryRunner.query(
      'ALTER TABLE "users" DROP COLUMN "password_hash", DROP COLUMN "must_change_password"',
    );
  }

  async down(): Promise<void> {
    throw new Error(
      'Firebase identity cutover is irreversible; restore a database backup if needed.',
    );
  }
}
