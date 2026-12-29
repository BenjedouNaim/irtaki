import { MigrationInterface, QueryRunner } from 'typeorm';

export class MemorizationCorrections1723820112000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE memorization_corrections (
      membership_id uuid NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
      corrected_on date NOT NULL,
      revision uuid NOT NULL,
      old_coverage int4multirange NOT NULL,
      program_coverage int4multirange NOT NULL,
      PRIMARY KEY (membership_id, corrected_on),
      CHECK (old_coverage <@ '{[1,6215)}'::int4multirange AND program_coverage <@ '{[1,6215)}'::int4multirange),
      CHECK (NOT (old_coverage && program_coverage))
    )`);
    await this.guard(q, true);
  }
  async down(q: QueryRunner) {
    await q.query(`DO $$ BEGIN IF EXISTS (SELECT FROM memorization_corrections) THEN
      RAISE EXCEPTION 'Cannot discard student corrections'; END IF; END $$`);
    await this.guard(q, false);
    await q.query('DROP TABLE memorization_corrections');
  }
  private async guard(q: QueryRunner, corrected: boolean) {
    const old = corrected
      ? `COALESCE((SELECT old_coverage FROM memorization_corrections
        WHERE membership_id=c.membership_id ORDER BY corrected_on DESC LIMIT 1),o.old_coverage)`
      : 'o.old_coverage';
    await q.query(`CREATE OR REPLACE FUNCTION prevent_old_program_coverage_overlap() RETURNS trigger AS $$
      BEGIN
        IF EXISTS (SELECT 1 FROM memorization_coverage c JOIN onboarding_registrations o ON o.membership_id=c.membership_id
          WHERE c.id=NEW.coverage_id AND ${old} && int4range(NEW.start_ordinal,NEW.end_ordinal+1)) THEN
          RAISE EXCEPTION 'program coverage overlaps old coverage' USING ERRCODE='23514';
        END IF;
        RETURN NEW;
      END; $$ LANGUAGE plpgsql`);
  }
}
