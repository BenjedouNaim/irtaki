import { MigrationInterface, QueryRunner } from 'typeorm';
export class AllowRosterAssignment1723820111000 implements MigrationInterface {
  async up(q: QueryRunner) {
    // A first-time registrant may later be assigned without changing their original answer.
    await q.query(`ALTER TABLE onboarding_registrations DROP CONSTRAINT onboarding_registrations_check1,
 ADD CONSTRAINT onboarding_new_baseline CHECK(existing_student OR isempty(program_coverage))`);
  }
  async down(q: QueryRunner) {
    await q.query(`ALTER TABLE onboarding_registrations DROP CONSTRAINT onboarding_new_baseline,
 ADD CONSTRAINT onboarding_registrations_check1 CHECK(existing_student OR (isempty(program_coverage) AND membership_id IS NULL))`);
  }
}
