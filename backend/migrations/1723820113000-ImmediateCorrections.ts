import { MigrationInterface, QueryRunner } from 'typeorm';

export class ImmediateCorrections1723820113000 implements MigrationInterface {
  async up(q: QueryRunner) {
    // NULL preserves the original next-day semantics of earlier corrections.
    await q.query(`ALTER TABLE memorization_corrections ADD COLUMN preserved_tasks jsonb
      CHECK (jsonb_typeof(preserved_tasks) = 'object')`);
  }
  async down(q: QueryRunner) {
    await q.query(`DO $$ BEGIN IF EXISTS (SELECT FROM memorization_corrections WHERE preserved_tasks IS NOT NULL) THEN
      RAISE EXCEPTION 'Cannot discard preserved assignment history'; END IF; END $$`);
    await q.query(
      'ALTER TABLE memorization_corrections DROP COLUMN preserved_tasks',
    );
  }
}
