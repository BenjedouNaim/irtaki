import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMemorizationSessions1723820105000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    // Untimed memo_done rows are grandfathered. No repetition or timing
    // evidence exists for those rows.
    await qr.query(`
      ALTER TABLE student_daily_activities
        ADD COLUMN memo_timing jsonb,
        ADD COLUMN repetition_timing jsonb,
        ADD CONSTRAINT activity_session_completion CHECK (
          (memo_timing IS NULL OR (memo_start IS NOT NULL AND jsonb_typeof(memo_timing) = 'object'))
          AND (repetition_timing IS NULL OR (memo_done AND memo_timing IS NOT NULL AND jsonb_typeof(repetition_timing) = 'object'))
          AND (NOT memo_done OR memo_timing IS NULL OR repetition_timing IS NOT NULL)
        )
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE student_daily_activities
        DROP CONSTRAINT activity_session_completion,
        DROP COLUMN repetition_timing,
        DROP COLUMN memo_timing
    `);
  }
}
