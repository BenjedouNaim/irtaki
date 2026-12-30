import { MigrationInterface, QueryRunner } from 'typeorm';

export class CorrectionDirection1723820115000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`ALTER TABLE memorization_corrections
      ADD COLUMN memorization_direction text
      CHECK (memorization_direction IN ('forward', 'reverse'))`);
  }
  async down(q: QueryRunner) {
    await q.query(
      'ALTER TABLE memorization_corrections DROP COLUMN memorization_direction',
    );
  }
}
