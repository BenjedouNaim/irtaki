import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { OnboardingRegistration } from '../domain/onboarding-registration';
import { CoverageSet } from '../../progress/domain/coverage-set';
import { AyahRange } from '../../progress/domain/ayah-range';
import { CoverageRepository } from '../../progress/infrastructure/coverage.repository';
import {
  MEMBERSHIP_REPOSITORY,
  type IMembershipRepository,
} from '../../memberships/domain/membership.repository.interface';

const claimedError = () =>
  new ConflictException({
    error: 'PHONE_ALREADY_CLAIMED',
    message:
      'رقم الهاتف مرتبط بحساب آخر. يرجى تسجيل الدخول باستخدام حساب Google الأصلي.',
  });

function multirange(set: CoverageSet): string {
  return `{${set.intervals.map((r) => `[${r.startOrdinal},${r.endOrdinal + 1})`).join(',')}}`;
}

@Injectable()
export class OnboardingRepository {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(MEMBERSHIP_REPOSITORY)
    private readonly memberships: IMembershipRepository,
    private readonly coverage: CoverageRepository,
  ) {}

  async isCompleted(userId: string): Promise<boolean> {
    const rows = await this.dataSource.query<Array<{ completed: boolean }>>(
      'SELECT EXISTS (SELECT 1 FROM onboarding_registrations WHERE user_id = $1) AS completed',
      [userId],
    );
    return rows[0].completed;
  }

  // Do not reveal whether an unclaimed phone number matches a roster or the group identity.
  async checkPhone(phone: string): Promise<void> {
    const rows = await this.dataSource.query<Array<{ claimed: boolean }>>(
      'SELECT EXISTS (SELECT 1 FROM student_roster_links WHERE phone_number = $1 AND claimed_by IS NOT NULL) AS claimed',
      [phone],
    );
    if (rows[0].claimed) throw claimedError();
  }

  async complete(
    userId: string,
    registration: OnboardingRegistration,
    hizbRanges: readonly AyahRange[],
  ): Promise<'User' | 'Student'> {
    return this.dataSource.transaction(async (manager) => {
      // Serializes concurrent completion for one account and prevents a concurrent
      // role promotion from being overwritten. The roster row independently guards claims.
      const users = await manager.query<
        Array<{ role: string; timezone: string }>
      >('SELECT role, timezone FROM users WHERE id = $1 FOR UPDATE', [userId]);
      const user = users[0];
      const prior = await manager.query<Array<{ user_id: string }>>(
        'SELECT user_id FROM onboarding_registrations WHERE user_id = $1',
        [userId],
      );
      if (prior.length || user?.role !== 'User')
        throw new ConflictException({
          error: 'ONBOARDING_COMPLETED',
          message: 'تم استكمال التسجيل مسبقاً',
        });

      const p = registration.profile;
      let membershipId: string | null = null;
      if (p.existing_student) {
        const links = await manager.query<
          Array<{
            group_id: string;
            claimed_by: string | null;
            lifecycle_state: string;
            gender: string;
          }>
        >(
          `SELECT l.group_id, l.claimed_by, g.lifecycle_state, g.gender
           FROM student_roster_links l JOIN groups g ON g.id = l.group_id
           WHERE l.phone_number = $1 FOR UPDATE OF l, g`,
          [p.phone_number],
        );
        const link = links[0];
        if (link?.claimed_by) throw claimedError();
        if (link) {
          if (link.lifecycle_state !== 'Active' || link.gender !== p.gender) {
            throw new ConflictException({
              error: 'ROSTER_MISMATCH',
              message:
                'تعذر ربط الحساب بالحلقة. يرجى التحقق من بياناتك والتواصل مع الإدارة.',
            });
          }
          const member = await this.memberships.create(
            {
              userId,
              groupId: link.group_id,
              joinRequestId: null,
              timezone: user.timezone,
            },
            manager,
          );
          membershipId = member.id;
          await this.coverage.seedFromIntervals(
            membershipId,
            registration.programCoverage,
            hizbRanges,
            manager,
          );
          await manager.query(
            'UPDATE student_roster_links SET claimed_by = $2, claimed_at = now() WHERE phone_number = $1',
            [p.phone_number, userId],
          );
        }
      }
      const role = membershipId ? 'Student' : 'User';
      await manager.query(
        `INSERT INTO onboarding_registrations (user_id, existing_student, first_name, last_name, gender, birth_date, phone_number, occupation, country_code, city, old_coverage, program_coverage, membership_id, memorization_direction)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::int4multirange,$12::int4multirange,$13,$14)`,
        [
          userId,
          p.existing_student,
          p.first_name,
          p.last_name,
          p.gender,
          p.birth_date,
          p.phone_number,
          p.occupation,
          p.country_code,
          p.city,
          multirange(registration.oldCoverage),
          multirange(registration.programCoverage),
          membershipId,
          p.memorization_direction,
        ],
      );
      await manager.query(
        'UPDATE users SET full_name=$2, gender=$3, role=$4, updated_at=now() WHERE id=$1',
        [userId, registration.fullName, p.gender, role],
      );
      return role;
    });
  }
}
