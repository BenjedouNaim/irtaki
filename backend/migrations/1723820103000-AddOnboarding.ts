import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOnboarding1723820103000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    // The roster is populated by a separate, later CSV import. Phone numbers
    // here are canonical E.164; a claim remains associated with its original user.
    await qr.query(`CREATE TABLE student_roster_links (
      phone_number varchar(16) PRIMARY KEY CHECK (phone_number ~ '^\\+[1-9][0-9]{1,14}$'),
      group_id uuid NOT NULL REFERENCES groups(id),
      claimed_by uuid UNIQUE REFERENCES users(id),
      claimed_at timestamptz,
      CHECK ((claimed_by IS NULL) = (claimed_at IS NULL))
    )`);
    await qr.query(`CREATE TABLE onboarding_registrations (
      user_id uuid PRIMARY KEY REFERENCES users(id),
      existing_student boolean NOT NULL,
      first_name varchar(80) NOT NULL CHECK (length(trim(first_name)) > 0),
      last_name varchar(80) NOT NULL CHECK (length(trim(last_name)) > 0),
      gender varchar NOT NULL CHECK (gender IN ('Male', 'Female')),
      birth_date date NOT NULL CHECK (birth_date <= CURRENT_DATE),
      phone_number varchar(16) NOT NULL CHECK (phone_number ~ '^\\+[1-9][0-9]{1,14}$'),
      occupation varchar(160) NOT NULL CHECK (length(trim(occupation)) > 0),
      country_code varchar(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
      city varchar(160) NOT NULL CHECK (length(trim(city)) > 0),
      old_coverage int4multirange NOT NULL,
      program_coverage int4multirange NOT NULL,
      membership_id uuid UNIQUE REFERENCES memberships(id),
      created_at timestamptz NOT NULL DEFAULT now(),
      CHECK (NOT (old_coverage && program_coverage)),
      CHECK (existing_student OR (isempty(program_coverage) AND membership_id IS NULL))
    )`);
    // The program's materialized coverage may never include old memorization,
    // even when updated later by a report/reconciliation job.
    await qr.query(`CREATE FUNCTION prevent_old_program_coverage_overlap() RETURNS trigger AS $$
      BEGIN
        IF EXISTS (SELECT 1 FROM memorization_coverage c JOIN onboarding_registrations o ON o.membership_id = c.membership_id
          WHERE c.id = NEW.coverage_id AND o.old_coverage && int4range(NEW.start_ordinal, NEW.end_ordinal + 1)) THEN
          RAISE EXCEPTION 'program coverage overlaps old coverage' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      END;
    $$ LANGUAGE plpgsql`);
    await qr.query(`CREATE TRIGGER prevent_old_program_coverage_overlap BEFORE INSERT OR UPDATE ON coverage_intervals
      FOR EACH ROW EXECUTE FUNCTION prevent_old_program_coverage_overlap()`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(
      'DROP TRIGGER prevent_old_program_coverage_overlap ON coverage_intervals',
    );
    await qr.query('DROP FUNCTION prevent_old_program_coverage_overlap()');
    await qr.query('DROP TABLE onboarding_registrations');
    await qr.query('DROP TABLE student_roster_links');
  }
}
