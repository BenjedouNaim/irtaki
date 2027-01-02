import { MigrationInterface, QueryRunner } from 'typeorm';

export class StudentArchive1723820116000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`ALTER TABLE memberships
      ADD COLUMN archived_at timestamptz,
      ADD COLUMN archive_gaps datemultirange NOT NULL DEFAULT '{}',
      ADD CONSTRAINT archive_ended CHECK (archived_at IS NULL OR
        (state='Terminated' AND ended_at IS NOT NULL AND ended_by IS NOT NULL))`);
    await q.query(`CREATE UNIQUE INDEX membership_current_or_archived ON memberships(user_id)
      WHERE state='Active' OR archived_at IS NOT NULL`);
  }
  async down(q: QueryRunner) {
    await q.query(`DO $$ BEGIN IF EXISTS (SELECT FROM memberships WHERE archived_at IS NOT NULL OR archive_gaps <> '{}')
      THEN RAISE EXCEPTION 'Cannot discard student archive history'; END IF; END $$`);
    await q.query('DROP INDEX membership_current_or_archived');
    await q.query(
      'ALTER TABLE memberships DROP COLUMN archived_at, DROP COLUMN archive_gaps',
    );
  }
}
