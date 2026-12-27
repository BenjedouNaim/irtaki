import { MigrationInterface, QueryRunner } from 'typeorm';

export class ScopeSupervisors1723820109000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users ADD COLUMN supervisor_scope varchar,
        DROP CONSTRAINT users_role_check;
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM users WHERE role = 'Assistant') THEN
          RAISE EXCEPTION 'Resolve legacy Assistant accounts before migrating supervisor access';
        END IF;
      END $$;
      ALTER TABLE groups DROP COLUMN assistant_id;
      DROP INDEX "DB-UQ-08";
      UPDATE users SET role = 'Supervisor', supervisor_scope = 'Both' WHERE role = 'Admin';
      ALTER TABLE users ADD CONSTRAINT users_role_check
        CHECK (role IN ('Supervisor', 'Teacher', 'Student', 'User')),
        ADD CONSTRAINT users_supervisor_scope_check CHECK (
          (role = 'Supervisor' AND supervisor_scope IS NOT NULL AND supervisor_scope IN ('Male', 'Female', 'Both'))
          OR (role <> 'Supervisor' AND supervisor_scope IS NULL)
        );
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users DROP CONSTRAINT users_role_check, DROP CONSTRAINT users_supervisor_scope_check;
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM users WHERE role = 'Supervisor' AND supervisor_scope <> 'Both')
          OR (SELECT count(*) FROM users WHERE role = 'Supervisor') > 1 THEN
          RAISE EXCEPTION 'Scoped or multiple supervisors cannot be converted to a single admin';
        END IF;
      END $$;
      ALTER TABLE groups ADD COLUMN assistant_id uuid,
        ADD CONSTRAINT fk_groups_assistant FOREIGN KEY (assistant_id) REFERENCES users(id) ON DELETE RESTRICT;
      CREATE INDEX idx_groups_assistant_id ON groups (assistant_id);
      UPDATE users SET role = 'Admin' WHERE role = 'Supervisor';
      ALTER TABLE users DROP COLUMN supervisor_scope, ADD CONSTRAINT users_role_check
        CHECK (role IN ('Admin', 'Assistant', 'Teacher', 'Student', 'User'));
      CREATE UNIQUE INDEX "DB-UQ-08" ON users (role) WHERE role = 'Admin';
    `);
  }
}
