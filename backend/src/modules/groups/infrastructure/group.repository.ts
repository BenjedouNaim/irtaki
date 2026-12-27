import type { SupervisorScope } from '../../identity/domain/user-role.enum';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  GroupLifecycleTransition,
  GroupListRow,
  IGroupRepository,
} from '../domain/group.repository.interface';
import { GroupTypeOrmEntity } from './group.typeorm-entity';
import { MembershipTypeOrmEntity } from './membership.typeorm-entity';
import { UserTypeOrmEntity } from '../../identity/infrastructure/user.typeorm-entity';

interface RawGroupListRow {
  id: string;
  name: string;
  gender: string;
  recitation_day: number | string;
  lifecycle_state: string;
  created_at: string | Date;
  teacher_id: string;
  teacher_full_name: string | null;
}

@Injectable()
export class GroupRepository implements IGroupRepository {
  constructor(
    @InjectRepository(GroupTypeOrmEntity)
    private readonly groupRepo: Repository<GroupTypeOrmEntity>,
  ) {}

  async findAllForList(scope?: SupervisorScope): Promise<GroupListRow[]> {
    const rows = await this.groupRepo
      .createQueryBuilder('g')
      .leftJoin(UserTypeOrmEntity, 't', 't.id = g.teacher_id')
      .select([
        'g.id AS id',
        'g.name AS name',
        'g.gender AS gender',
        'g.recitation_day AS recitation_day',
        'g.lifecycle_state AS lifecycle_state',
        'g.created_at AS created_at',
        't.id AS teacher_id',
        't.full_name AS teacher_full_name',
      ])
      .where("(:scope = 'Both' OR g.gender = :scope)", {
        scope,
      })
      .orderBy('g.created_at', 'DESC')
      .getRawMany<RawGroupListRow>();
    return rows.map((r) => this.mapRawToGroupListRow(r));
  }

  /**
   * API-009's Supervisor `group_count`. Archived groups are counted: `GET /groups`
   * returns them too (APIS §10.4 declares no lifecycle filter), and SCR-27 —
   * the list this tile taps into (UF §10) — shows them with a lifecycle
   * badge, so a tile that excluded them would contradict the screen it opens.
   */
  async countAll(scope?: SupervisorScope): Promise<number> {
    const rows = await this.groupRepo.query<Array<{ count: number }>>(
      "SELECT COUNT(*)::int AS count FROM groups WHERE ($1::text = 'Both' OR gender = $1)",
      [scope],
    );

    return rows[0]?.count ?? 0;
  }

  async findByStaffIdForList(staffId: string): Promise<GroupListRow[]> {
    const rows = await this.groupRepo
      .createQueryBuilder('g')
      .leftJoin(UserTypeOrmEntity, 't', 't.id = g.teacher_id')
      .where('g.teacher_id = :staffId', {
        staffId,
      })
      .select([
        'g.id AS id',
        'g.name AS name',
        'g.gender AS gender',
        'g.recitation_day AS recitation_day',
        'g.lifecycle_state AS lifecycle_state',
        'g.created_at AS created_at',
        't.id AS teacher_id',
        't.full_name AS teacher_full_name',
      ])
      .orderBy('g.created_at', 'DESC')
      .getRawMany<RawGroupListRow>();

    return rows.map((r) => this.mapRawToGroupListRow(r));
  }

  async findByActiveMemberForList(
    userId: string,
  ): Promise<GroupListRow | null> {
    const row = await this.groupRepo
      .createQueryBuilder('g')
      .innerJoin(
        MembershipTypeOrmEntity,
        'm',
        'm.group_id = g.id AND m.state = :state AND m.user_id = :userId',
        { state: 'Active', userId },
      )
      .leftJoin(UserTypeOrmEntity, 't', 't.id = g.teacher_id')
      .select([
        'g.id AS id',
        'g.name AS name',
        'g.gender AS gender',
        'g.recitation_day AS recitation_day',
        'g.lifecycle_state AS lifecycle_state',
        'g.created_at AS created_at',
        't.id AS teacher_id',
        't.full_name AS teacher_full_name',
      ])
      .orderBy('g.created_at', 'DESC')
      .getRawOne<RawGroupListRow>();

    if (!row) {
      return null;
    }

    return this.mapRawToGroupListRow(row);
  }

  async findByIdForDetail(groupId: string): Promise<GroupListRow | null> {
    const row = await this.groupRepo
      .createQueryBuilder('g')
      .leftJoin(UserTypeOrmEntity, 't', 't.id = g.teacher_id')
      .where('g.id = :groupId', { groupId })
      .select([
        'g.id AS id',
        'g.name AS name',
        'g.gender AS gender',
        'g.recitation_day AS recitation_day',
        'g.lifecycle_state AS lifecycle_state',
        'g.created_at AS created_at',
        't.id AS teacher_id',
        't.full_name AS teacher_full_name',
      ])
      .getRawOne<RawGroupListRow>();

    if (!row) {
      return null;
    }

    return this.mapRawToGroupListRow(row);
  }

  async findByActiveMemberAndGroupId(
    userId: string,
    groupId: string,
  ): Promise<GroupListRow | null> {
    const row = await this.groupRepo
      .createQueryBuilder('g')
      .innerJoin(
        MembershipTypeOrmEntity,
        'm',
        'm.group_id = g.id AND m.state = :state AND m.user_id = :userId',
        { state: 'Active', userId },
      )
      .leftJoin(UserTypeOrmEntity, 't', 't.id = g.teacher_id')
      .where('g.id = :groupId', { groupId })
      .select([
        'g.id AS id',
        'g.name AS name',
        'g.gender AS gender',
        'g.recitation_day AS recitation_day',
        'g.lifecycle_state AS lifecycle_state',
        'g.created_at AS created_at',
        't.id AS teacher_id',
        't.full_name AS teacher_full_name',
      ])
      .getRawOne<RawGroupListRow>();

    if (!row) {
      return null;
    }

    return this.mapRawToGroupListRow(row);
  }

  async findByName(name: string): Promise<GroupListRow | null> {
    const row = await this.groupRepo
      .createQueryBuilder('g')
      .leftJoin(UserTypeOrmEntity, 't', 't.id = g.teacher_id')
      .where('g.name = :name', { name: name.trim() })
      .select([
        'g.id AS id',
        'g.name AS name',
        'g.gender AS gender',
        'g.recitation_day AS recitation_day',
        'g.lifecycle_state AS lifecycle_state',
        'g.created_at AS created_at',
        't.id AS teacher_id',
        't.full_name AS teacher_full_name',
      ])
      .getRawOne<RawGroupListRow>();

    if (!row) {
      return null;
    }

    return this.mapRawToGroupListRow(row);
  }

  async create(groupData: {
    id: string;
    name: string;
    gender: 'Male' | 'Female';
    recitationDay: number;
    lifecycleState?: string;
    teacherId: string;
    createdBy: string;
  }): Promise<GroupListRow> {
    const entity = this.groupRepo.create({
      id: groupData.id,
      name: groupData.name.trim(),
      gender: groupData.gender,
      recitationDay: groupData.recitationDay,
      lifecycleState: groupData.lifecycleState ?? 'Active',
      teacherId: groupData.teacherId,
      createdBy: groupData.createdBy,
    });

    await this.groupRepo.save(entity);
    const created = await this.findByIdForDetail(groupData.id);
    return created!;
  }

  async updateName(id: string, name: string): Promise<GroupListRow | null> {
    const updateResult = await this.groupRepo.update(
      { id },
      { name: name.trim() },
    );

    if (!updateResult.affected || updateResult.affected === 0) {
      return null;
    }

    return this.findByIdForDetail(id);
  }

  /** Guarded by `lifecycle_state = 'Active'` — see the interface (BR-42, TS §20). */
  async updateStaff(
    id: string,
    fields: { teacherId?: string },
  ): Promise<GroupListRow | null> {
    const updateFields: { teacherId?: string } = {};
    if (fields.teacherId !== undefined) {
      updateFields.teacherId = fields.teacherId;
    }

    if (Object.keys(updateFields).length === 0) {
      return this.findByIdForDetail(id);
    }

    const updateResult = await this.groupRepo.update({ id }, updateFields);

    if (!updateResult.affected || updateResult.affected === 0) {
      return null;
    }

    return this.findByIdForDetail(id);
  }

  /**
   * The un-archive half of UC-13, guarded the same way its archival twin is.
   *
   * The `lifecycle_state = 'Archived'` predicate matters more here than it
   * looks: an un-archive that read `Archived` a moment before a concurrent
   * archive committed would otherwise clobber it, leaving the group `Active`
   * with `archived_at` cleared **after** that archive's cascade had already
   * auto-rejected its whole Pending queue (FR-REQ-08) — and nothing in the API
   * revives a rejected request (APIS §10.4). 0 rows means the group was
   * already `Active`; that is BR-42's no-op, not an error.
   */
  async unarchive(groupId: string): Promise<GroupLifecycleTransition> {
    const changedRows = unwrapReturning<{ id: string }>(
      await this.groupRepo.query(
        `UPDATE groups
            SET lifecycle_state = 'Active',
                archived_at = NULL,
                updated_at = now()
          WHERE id = $1 AND lifecycle_state = 'Archived'
          RETURNING id`,
        [groupId],
      ),
    );

    return {
      changed: changedRows.length > 0,
      group: await this.findByIdForDetail(groupId),
    };
  }

  async archive(
    groupId: string,
    archivedAt: Date,
  ): Promise<GroupLifecycleTransition> {
    const outcome = await this.groupRepo.manager.transaction(
      async (manager) => {
        const archivedRows = unwrapReturning<{ id: string }>(
          await manager.query(
            `UPDATE groups
                SET lifecycle_state = 'Archived',
                    archived_at = $2,
                    updated_at = now()
              WHERE id = $1 AND lifecycle_state = 'Active'
              RETURNING id`,
            [groupId, archivedAt],
          ),
        );

        return { changed: archivedRows.length > 0 };
      },
    );
    return { ...outcome, group: await this.findByIdForDetail(groupId) };
  }

  async hasMembershipHistory(groupId: string): Promise<boolean> {
    const count = await this.groupRepo.manager
      .getRepository(MembershipTypeOrmEntity)
      .count({
        where: { groupId },
      });

    return count > 0;
  }

  async hasActiveMembership(userId: string): Promise<boolean> {
    const count = await this.groupRepo.manager
      .getRepository(MembershipTypeOrmEntity)
      .count({
        where: { userId, state: 'Active' },
      });

    return count > 0;
  }

  async deleteById(groupId: string): Promise<boolean> {
    return this.groupRepo.manager.transaction(async (manager) => {
      // Pre-onboarding databases can retain rejected applications with a restrictive FK.
      await manager.query('DELETE FROM join_requests WHERE group_id = $1', [
        groupId,
      ]);
      const deleteResult = await manager.delete(GroupTypeOrmEntity, {
        id: groupId,
      });

      return (deleteResult.affected ?? 0) > 0;
    });
  }

  private mapRawToGroupListRow(raw: RawGroupListRow): GroupListRow {
    return {
      id: raw.id,
      name: raw.name,
      gender: raw.gender,
      recitation_day: Number(raw.recitation_day),
      lifecycle_state: raw.lifecycle_state,
      created_at: new Date(raw.created_at),
      teacher: {
        id: raw.teacher_id,
        full_name: raw.teacher_full_name ?? null,
      },
    };
  }
}

/**
 * `EntityManager.query` surfaces an `UPDATE … RETURNING` result either as the
 * row array itself or as the driver's `[rows, affectedCount]` pair, depending on
 * the call path. The enrollment repository's conditional updates normalise it
 * the same way; this keeps the shape decision in one expression instead of
 * scattering unchecked member access through the query sites.
 */
function unwrapReturning<T>(result: unknown): T[] {
  if (!Array.isArray(result)) {
    return [];
  }
  if (Array.isArray(result[0])) {
    return result[0] as T[];
  }
  return result as T[];
}
