import { MigrationInterface, QueryRunner } from 'typeorm';

export class StudentDayAdvance1723820114000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query('ALTER TABLE memberships ADD COLUMN advanced_through date');
  }
  async down(q: QueryRunner) {
    await q.query('ALTER TABLE memberships DROP COLUMN advanced_through');
  }
}
