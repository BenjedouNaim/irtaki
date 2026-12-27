import { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowTeacherOnlyGroups1723820108000 implements MigrationInterface {
  async up(qr: QueryRunner): Promise<void> {
    // Retain legacy links until supervisor scopes are assigned explicitly.
    await qr.query(
      'ALTER TABLE groups ALTER COLUMN assistant_id DROP NOT NULL',
    );
  }
  async down(qr: QueryRunner): Promise<void> {
    // Fail rather than guessing an assistant for any teacher-only group.
    await qr.query('ALTER TABLE groups ALTER COLUMN assistant_id SET NOT NULL');
  }
}
