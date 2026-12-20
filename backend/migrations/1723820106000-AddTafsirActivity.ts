import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTafsirActivity1723820106000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE student_daily_activities
        ADD COLUMN tafsir_done boolean NOT NULL DEFAULT false
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE student_daily_activities DROP COLUMN tafsir_done
    `);
  }
}
