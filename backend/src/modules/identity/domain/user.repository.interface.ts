import { EntityManager } from 'typeorm';
import { User } from './user.entity';
import {
  PromotionTargetRole,
  SupervisorScope,
  UserRole,
} from './user-role.enum';

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

/**
 * One row of the user directory (API-053). Deliberately not the `User`
 * entity: a list read needs neither the Firebase identity nor the rest of the
 * account state, and `createdAt` travels as the projected sort-key string
 * (ISO-8601 UTC, microsecond precision) rather than a `Date`, because the
 * keyset cursor must compare exactly what the database ordered by.
 */
export interface UserDirectoryRecord {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  supervisorScope?: SupervisorScope | null;
  archived_on?: string;
  group?: { id: string; name: string; membership_id: string };
  gender?: string;
  onboarded?: boolean;
  createdAt: string;
}

/** Keyset position in `created_at DESC, id DESC` (APIS §9.2/§9.4). */
export interface UsersCursor {
  id: string;
  sortKey: { createdAt: string };
}

export interface FindUsersPageParams {
  view?: 'requests' | 'assigned' | 'archived';
  search?: string;
  filterGender?: string;
  gender?: SupervisorScope;
  /** APIS §9.3 `role` filter; `null` = the unfiltered, all-roles directory. */
  role: UserRole | null;
  limit: number;
  cursor: UsersCursor | null;
}

export interface UserDirectoryPage {
  rows: UserDirectoryRecord[];
  hasMore: boolean;
}

/**
 * How many accounts hold each role — the input to API-009's Supervisor
 * `staff_count` and `student_count` tiles (APIS §10.3). A role with no
 * account is simply absent from the map; the caller reads a missing role as
 * zero, which is a genuine count and not a defaulted unknown (DEC-B04).
 */
export type UserRoleCounts = Partial<Record<UserRole, number>>;

export interface IUserRepository {
  findByFirebaseUid(firebaseUid: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  /**
   * API-053 — one page of the user directory, `created_at DESC` (APIS §9.4),
   * optionally narrowed to a single role for the staff-assignment picker
   * (F-GRP-04). `hasMore` comes from reading one row past `limit`, never a
   * `COUNT(*)` (APIS §9.1: no totals on any collection).
   */
  findPageByRole(params: FindUsersPageParams): Promise<UserDirectoryPage>;
  /**
   * API-009's two Supervisor population tiles, from ONE `GROUP BY role` pass over
   * `users` — never one `COUNT(*)` per role, and never a page of the
   * cursor-paginated directory measured by its length (APIS §9.1 puts no
   * total on any collection, so a page cannot answer this).
   */
  countByRole(gender?: SupervisorScope): Promise<UserRoleCounts>;
  save(user: User): Promise<User>;
  create(user: User): Promise<User>;
  promoteToStudent(
    userId: string,
    fullName: string,
    gender: 'Male' | 'Female',
    manager: EntityManager,
  ): Promise<void>;
  demoteToUser(userId: string, manager: EntityManager): Promise<void>;
  hasCompletedOnboarding(userId: string): Promise<boolean>;
  /** Compare-and-set the observed role, preserving any existing grant. */
  promoteFromUserRole(
    userId: string,
    role: PromotionTargetRole,
    scope?: SupervisorScope,
    previousRole?: UserRole,
  ): Promise<boolean>;
}
