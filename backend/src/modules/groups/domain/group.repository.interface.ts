import type { SupervisorScope } from '../../identity/domain/user-role.enum';
export const GROUP_REPOSITORY = Symbol('GROUP_REPOSITORY');

export interface GroupStaffSummary {
  id: string;
  full_name: string | null;
}

export interface GroupListRow {
  id: string;
  name: string;
  gender: string;
  recitation_day: number;
  lifecycle_state: string;
  created_at: Date;
  teacher: GroupStaffSummary;
}

/** Outcome of a guarded UC-13 lifecycle flip. */
export interface GroupLifecycleTransition {
  /** False when the guard matched nothing — the group was already in the
   *  target state, which BR-42 makes a no-op rather than an error. */
  changed: boolean;
  group: GroupListRow | null;
}

export interface IGroupRepository {
  findAllForList(scope?: SupervisorScope): Promise<GroupListRow[]>;
  /**
   * API-009's Supervisor `group_count` — every group row, archived included, so
   * the tile and the `GET /groups` list the tile taps through to
   * (APIS §10.4, which applies no lifecycle filter either) always agree.
   * ONE parameterised `COUNT(*)`; the list read is never fetched just to be
   * measured.
   */
  countAll(scope?: SupervisorScope): Promise<number>;
  findByStaffIdForList(staffId: string): Promise<GroupListRow[]>;
  findByActiveMemberForList(userId: string): Promise<GroupListRow | null>;
  findByIdForDetail(groupId: string): Promise<GroupListRow | null>;
  findByActiveMemberAndGroupId(
    userId: string,
    groupId: string,
  ): Promise<GroupListRow | null>;
  findByName(name: string): Promise<GroupListRow | null>;
  create(group: {
    id: string;
    name: string;
    gender: 'Male' | 'Female';
    recitationDay: number;
    lifecycleState?: string;
    teacherId: string;
    createdBy: string;
  }): Promise<GroupListRow>;
  updateName(id: string, name: string): Promise<GroupListRow | null>;
  updateStaff(
    id: string,
    fields: { teacherId?: string },
  ): Promise<GroupListRow | null>;
  unarchive(groupId: string): Promise<GroupLifecycleTransition>;
  archive(groupId: string, archivedAt: Date): Promise<GroupLifecycleTransition>;
  hasMembershipHistory(groupId: string): Promise<boolean>;
  hasActiveMembership(userId: string): Promise<boolean>;
  deleteById(groupId: string): Promise<boolean>;
}
