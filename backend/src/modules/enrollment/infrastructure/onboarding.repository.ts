import type { SupervisorScope } from '../../identity/domain/user-role.enum';
import { canPlaceStudent } from '../domain/roster-placement';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { OnboardingRegistration } from '../domain/onboarding-registration';
import { CoverageSet } from '../../progress/domain/coverage-set';
import { AyahRange } from '../../progress/domain/ayah-range';
import { CoverageRepository } from '../../progress/infrastructure/coverage.repository';
import {
  MEMBERSHIP_REPOSITORY,
  type IMembershipRepository,
} from '../../memberships/domain/membership.repository.interface';

interface RegistrationReview {
  existing_student: boolean;
  phone_number: string;
  birth_date: string;
  country_code: string;
  city: string;
  occupation: string;
  memorization_direction: string;
  old_coverage: string;
  program_coverage: string;
}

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

  async review(id: string, scope: SupervisorScope) {
    const [row] = await this.dataSource.query<RegistrationReview[]>(
      `SELECT o.existing_student,o.phone_number,o.birth_date::text,o.country_code,o.city,o.occupation,o.memorization_direction,o.old_coverage::text,o.program_coverage::text
 FROM onboarding_registrations o JOIN users u ON u.id=o.user_id
 WHERE u.id=$1 AND u.role='User' AND ($2::text='Both' OR u.gender=$2)`,
      [id, scope],
    );
    if (!row) throw new NotFoundException();
    return row;
  }
  async place(
    id: string,
    scope: SupervisorScope,
    group: string,
    from: string | null,
    baseline: (raw: string) => CoverageSet,
    hizbs: readonly AyahRange[],
  ) {
    return this.dataSource.transaction(async (manager) => {
      const [student] = await manager.query<
        {
          gender: string;
          timezone: string;
          role: string;
          program: string;
          start: string;
        }[]
      >(
        `SELECT u.gender,u.timezone,u.role,o.program_coverage::text AS program,(o.created_at AT TIME ZONE u.timezone)::date::text AS start
 FROM users u JOIN onboarding_registrations o ON o.user_id=u.id WHERE u.id=$1 AND ($2::text='Both' OR u.gender=$2) FOR UPDATE OF u,o`,
        [id, scope],
      );
      if (!student) throw new NotFoundException();
      // Lock both rosters in stable order against attendance saves and archive operations.
      const groups = await manager.query<
        { id: string; gender: string; lifecycle_state: string }[]
      >(
        'SELECT id,gender,lifecycle_state FROM groups WHERE id=ANY($1::uuid[]) AND gender=$2 ORDER BY id FOR UPDATE',
        [from ? [group, from] : [group], student.gender],
      );
      const target = groups.find(
        (g) => g.id === group && g.lifecycle_state === 'Active',
      );
      if (!target || (from && !groups.some((g) => g.id === from)))
        throw new NotFoundException();
      const [active] = await manager.query<{ id: string; group_id: string }[]>(
        "SELECT id,group_id FROM memberships WHERE user_id=$1 AND state='Active' FOR UPDATE",
        [id],
      );
      if (
        !canPlaceStudent(
          scope,
          { ...student, group_id: active?.group_id ?? null },
          target,
          from,
        )
      )
        throw new ConflictException({
          error: 'INVALID_PLACEMENT',
          message: 'تعذّر الإسناد. راجع دور الحساب وحلقته الحالية.',
        });
      if (active) {
        // Retain the student's membership, attendance, activity and coverage history.
        await manager.query(
          'UPDATE memberships SET group_id=$2,updated_at=now() WHERE id=$1',
          [active.id, group],
        );
        return { membership_id: active.id };
      }
      const member = await this.memberships.create(
        {
          userId: id,
          groupId: group,
          timezone: student.timezone,
          joinRequestId: null,
          startedAt: student.start,
        },
        manager,
      );
      await this.coverage.seedFromIntervals(
        member.id,
        baseline(student.program),
        hizbs,
        manager,
      );
      await manager.query(
        'UPDATE onboarding_registrations SET membership_id=$2 WHERE user_id=$1',
        [id, member.id],
      );
      await manager.query(
        "UPDATE users SET role='Student',updated_at=now() WHERE id=$1",
        [id],
      );
      return { membership_id: member.id };
    });
  }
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
