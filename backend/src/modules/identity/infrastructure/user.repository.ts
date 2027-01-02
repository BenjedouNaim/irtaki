import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import {
  FindUsersPageParams,
  IUserRepository,
  UserDirectoryPage,
  UserRoleCounts,
} from '../domain/user.repository.interface';
import { User } from '../domain/user.entity';
import {
  PromotionTargetRole,
  SupervisorScope,
  UserRole,
} from '../domain/user-role.enum';
import { UserTypeOrmEntity } from './user.typeorm-entity';

/** One raw `users` row of the directory projection (API-053). */
interface RawUserDirectoryRow {
  id: string;
  email: string;
  archived_on: string | null;
  full_name: string | null;
  role: string;
  supervisor_scope: SupervisorScope | null;
  gender: string;
  onboarded: boolean;
  group_id: string | null;
  group_name: string;
  membership_id: string;
  created_at: string;
}

@Injectable()
export class UserRepository implements IUserRepository {
  constructor(
    @InjectRepository(UserTypeOrmEntity)
    private readonly repo: Repository<UserTypeOrmEntity>,
  ) {}

  async findByFirebaseUid(firebaseUid: string): Promise<User | null> {
    const entity = await this.repo.findOne({ where: { firebaseUid } });
    if (!entity) return null;
    return this.toDomain(entity);
  }

  async findById(id: string): Promise<User | null> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) return null;
    return this.toDomain(entity);
  }

  async findPageByRole(
    params: FindUsersPageParams,
  ): Promise<UserDirectoryPage> {
    // One literal parameterised statement (TS §36): the optional role filter
    // and the optional keyset position are nullable parameters rather than
    // appended SQL. `created_at DESC, id DESC` is the fixed order APIS §9.4
    // pins to `/users`; the id tie-break (UUIDv7, time-ordered) is what makes
    // the cursor stable when two accounts share a `created_at`. The sort key
    // is projected as a full-precision ISO instant so the cursor compares
    // exactly what was ordered by. `LIMIT limit + 1` derives `hasMore`
    // without a COUNT (APIS §9.1).
    const rows = await this.repo.manager.query<RawUserDirectoryRow[]>(
      `SELECT u.id,
              u.email,
              u.full_name,
              u.role, u.supervisor_scope,u.gender,o.user_id IS NOT NULL AS onboarded,
              m.ended_at::text AS archived_on,g.id AS group_id,g.name AS group_name,m.id AS membership_id,
              to_char(u.created_at AT TIME ZONE 'UTC',
                      'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at
         FROM users u
         LEFT JOIN onboarding_registrations o ON o.user_id=u.id
         LEFT JOIN memberships m ON m.user_id=u.id AND (m.state='Active' OR m.archived_at IS NOT NULL)
         LEFT JOIN groups g ON g.id=m.group_id AND ($5='Both' OR g.gender=$5)
        WHERE ($1::text IS NULL OR u.role = $1::text OR ($1 = 'Supervisor' AND u.supervisor_scope IS NOT NULL))
          AND ($5::text = 'Both' OR u.gender = $5)
          AND ($6::text IS NULL OR ($6='requests' AND u.role='User' AND o.user_id IS NOT NULL AND m.archived_at IS NULL) OR ($6='assigned' AND u.role<>'User') OR ($6='archived' AND m.archived_at IS NOT NULL AND g.id IS NOT NULL))
          AND ($7::text IS NULL OR strpos(lower(concat_ws(' ',u.full_name,u.email)),lower($7))>0)
          AND ($8::text IS NULL OR u.gender=$8)
          AND ($2::timestamptz IS NULL
               OR u.created_at < $2::timestamptz
               OR (u.created_at = $2::timestamptz AND u.id < $3::uuid))
        ORDER BY u.created_at DESC, u.id DESC
        LIMIT $4`,
      [
        params.role,
        params.cursor?.sortKey.createdAt ?? null,
        params.cursor?.id ?? null,
        params.limit + 1,
        params.gender,
        params.view ?? null,
        params.search ?? null,
        params.filterGender ?? null,
      ],
    );

    const hasMore = rows.length > params.limit;
    const page = hasMore ? rows.slice(0, params.limit) : rows;
    return {
      rows: page.map((row) => ({
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        role: row.role as UserRole,
        supervisorScope: row.supervisor_scope,
        gender: row.gender,
        onboarded: row.onboarded,
        archived_on: row.archived_on ?? undefined,
        group: row.group_id
          ? {
              id: row.group_id,
              name: row.group_name,
              membership_id: row.membership_id,
            }
          : undefined,
        createdAt: row.created_at,
      })),
      hasMore,
    };
  }

  /**
   * API-009's Supervisor population tiles. ONE literal statement, one pass over
   * `users`, grouped by the role column — the table is bounded by the
   * center's own membership and there is no DB-IDX for a role count in
   * DBD §23, so no index is invented here for it (DBD's index set is
   * closed: "every index traces to a named read path").
   */
  async countByRole(gender?: SupervisorScope): Promise<UserRoleCounts> {
    const rows = await this.repo.manager.query<
      Array<{ role: string; count: number }>
    >(
      `SELECT u.role, COUNT(*)::int AS count FROM users u WHERE ($1::text = 'Both' OR u.gender = $1) GROUP BY u.role`,
      [gender],
    );

    const counts: UserRoleCounts = {};
    for (const row of rows) {
      counts[row.role as UserRole] = row.count;
    }
    return counts;
  }

  async save(user: User): Promise<User> {
    // Profile edits must never write a stale role or scope over a concurrent grant.
    await this.repo.update(user.id, { timezone: user.timezone });
    return user;
  }

  async create(user: User): Promise<User> {
    await this.repo.insert(this.toEntity(user));
    return user;
  }

  async promoteToStudent(
    userId: string,
    fullName: string,
    gender: 'Male' | 'Female',
    manager: EntityManager,
  ): Promise<void> {
    await manager.query(
      `UPDATE users
       SET role = 'Student',
           full_name = $2,
           gender = $3,
           updated_at = now()
       WHERE id = $1`,
      [userId, fullName, gender],
    );
  }

  async demoteToUser(userId: string, manager: EntityManager): Promise<void> {
    await manager.query(
      `UPDATE users
       SET role = CASE WHEN supervisor_scope IS NULL THEN 'User' ELSE 'Supervisor' END,
           updated_at = now()
       WHERE id = $1`,
      [userId],
    );
  }

  async hasCompletedOnboarding(userId: string): Promise<boolean> {
    const rows = await this.repo.query<{ completed: boolean }[]>(
      'SELECT EXISTS(SELECT 1 FROM onboarding_registrations WHERE user_id=$1) AS completed',
      [userId],
    );
    return rows[0].completed;
  }

  async promoteFromUserRole(
    userId: string,
    role: PromotionTargetRole,
    scope?: SupervisorScope,
    previousRole: UserRole = UserRole.User,
  ): Promise<boolean> {
    // TypeORM returns [rows, affectedCount] for raw UPDATE. SELECT gives a
    // single unambiguous result even when a concurrent grant won the race.
    const [result] = await this.repo.query<{ promoted: boolean }[]>(
      `WITH promoted AS (
         UPDATE users
            SET role = CASE WHEN $2::text = 'Supervisor' AND role <> 'User' THEN role ELSE $2 END,
                supervisor_scope = COALESCE(supervisor_scope, $3), updated_at = now()
          WHERE id = $1 AND role = $4 AND NOT EXISTS (SELECT FROM memberships WHERE user_id=$1 AND archived_at IS NOT NULL)
            AND (($2 = 'Supervisor' AND supervisor_scope IS NULL)
              OR ($2 = 'Teacher' AND role IN ('User','Supervisor')))
            AND EXISTS (SELECT 1 FROM onboarding_registrations WHERE user_id = $1)
          RETURNING id
       )
       SELECT EXISTS (SELECT 1 FROM promoted) AS promoted`,
      [userId, role, scope ?? null, previousRole],
    );
    return result.promoted;
  }

  private toDomain(entity: UserTypeOrmEntity): User {
    return new User({
      id: entity.id,
      email: entity.email,
      firebaseUid: entity.firebaseUid,
      role: entity.role as UserRole,
      supervisorScope: entity.supervisorScope,
      fullName: entity.fullName,
      gender: entity.gender as 'Male' | 'Female' | null,
      timezone: entity.timezone,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    });
  }

  private toEntity(domain: User): UserTypeOrmEntity {
    const entity = new UserTypeOrmEntity();
    entity.id = domain.id;
    entity.email = domain.email;
    entity.firebaseUid = domain.firebaseUid;
    entity.role = domain.role;
    entity.supervisorScope = domain.supervisorScope;
    entity.fullName = domain.fullName;
    entity.gender = domain.gender;
    entity.timezone = domain.timezone;
    entity.createdAt = domain.createdAt;
    entity.updatedAt = domain.updatedAt;
    return entity;
  }
}
