import { MigrationInterface, QueryRunner } from 'typeorm';

export class StudentDailyActivities1723820104000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    // Existing registrations are reset separately by the operator. No direction
    // is guessed for a previously registered student.
    await qr.query(
      `ALTER TABLE onboarding_registrations ADD COLUMN memorization_direction varchar CHECK (memorization_direction IN ('forward','reverse'))`,
    );
    // NOT VALID preserves legacy rows until the authorized deployment reset,
    // but enforces the required direction for every new or updated registration.
    await qr.query(
      `ALTER TABLE onboarding_registrations ADD CONSTRAINT onboarding_direction_required CHECK (memorization_direction IS NOT NULL) NOT VALID`,
    );
    await qr.query(`CREATE TABLE student_daily_activities (
      membership_id uuid NOT NULL REFERENCES memberships(id),
      activity_date date NOT NULL,
      memo_start integer CHECK (memo_start BETWEEN 1 AND 6214),
      memo_end integer CHECK (memo_end BETWEEN 1 AND 6214),
      memo_done boolean NOT NULL DEFAULT false,
      recent_done boolean NOT NULL DEFAULT false,
      rotating_done boolean NOT NULL DEFAULT false,
      PRIMARY KEY (membership_id, activity_date),
      CHECK ((memo_start IS NULL) = (memo_end IS NULL)),
      CHECK (memo_end >= memo_start),
      CHECK (NOT memo_done OR memo_start IS NOT NULL)
    )`);
  }
  async down(qr: QueryRunner): Promise<void> {
    await qr.query('DROP TABLE student_daily_activities');
    await qr.query(
      'ALTER TABLE onboarding_registrations DROP COLUMN memorization_direction',
    );
  }
}
