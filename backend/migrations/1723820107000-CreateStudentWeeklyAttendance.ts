import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStudentWeeklyAttendance1723820107000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`CREATE TABLE student_weekly_attendance (
      membership_id uuid NOT NULL REFERENCES memberships(id),
      week_start date NOT NULL,
      present boolean NOT NULL,
      PRIMARY KEY (membership_id, week_start)
    )`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query('DROP TABLE student_weekly_attendance');
  }
}
