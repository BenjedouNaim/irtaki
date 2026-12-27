import { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowDualRoles1723820110000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE users DROP CONSTRAINT users_supervisor_scope_check,
      ADD CONSTRAINT users_supervisor_scope_check CHECK (
        (role <> 'Supervisor' OR supervisor_scope IS NOT NULL)
        AND (role <> 'User' OR supervisor_scope IS NULL)
        AND (supervisor_scope IS NULL OR supervisor_scope IN ('Male','Female','Both'))
      )`);
  }

  async down(qr: QueryRunner): Promise<void> {
    // Refuse rollback while dual accounts exist instead of stripping access.
    await qr.query(`ALTER TABLE users DROP CONSTRAINT users_supervisor_scope_check,
      ADD CONSTRAINT users_supervisor_scope_check CHECK (
        (role = 'Supervisor' AND supervisor_scope IS NOT NULL AND supervisor_scope IN ('Male','Female','Both'))
        OR (role <> 'Supervisor' AND supervisor_scope IS NULL)
      )`);
  }
}
