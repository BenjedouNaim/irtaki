import { apiClient } from './client';

/** The five roles E-01 User can hold (DMS, APIS §10.13). */
export type UserRoleName = 'Teacher' | 'Supervisor' | 'Student' | 'User';

export interface UserListItem {
  id: string;
  supervisor_scope?: import('../auth/types').SupervisorScope;
  email: string;
  full_name: string | null;
  role: string;
  gender?: 'Male' | 'Female' | null;
  onboarded?: boolean;
  archived_on?: string;
  group?: { id: string; name: string; membership_id: string };
}

/** APIS §9.1 collection envelope — cursor block, no totals. */
export interface ListUsersResponse {
  data: UserListItem[];
  pagination: {
    next_cursor: string | null;
    has_more: boolean;
  };
}

/**
 * API-053 `GET /users?role=` query: the §9.3 `role` filter plus the §9.2
 * cursor params `/users` carries as an unbounded collection (SA §15
 * API-X04). Omitting `role` returns every role — the directory SCR-32 shows.
 */
export interface ListUsersParams {
  view?: 'requests' | 'assigned' | 'archived';
  search?: string;
  gender?: 'Male' | 'Female';
  role?: UserRoleName;
  cursor?: string;
  limit?: number;
}

/**
 * One page of the user directory (API-053), `created_at DESC` (APIS §9.4).
 * Returns the whole `{ data, pagination }` envelope because the cursor
 * block is part of what the list screen consumes.
 */
export async function listUsers(
  params: ListUsersParams = {},
): Promise<ListUsersResponse> {
  return apiClient.get<ListUsersResponse>('/users', {
    params: {
      ...(params.view && { view: params.view }),
      ...(params.search && { search: params.search }),
      ...(params.gender && { gender: params.gender }),
      ...(params.role ? { role: params.role } : {}),
      ...(params.cursor ? { cursor: params.cursor } : {}),
      ...(params.limit !== undefined ? { limit: params.limit } : {}),
    },
  });
}

/** Teacher picker for group creation and reassignment. */
export async function listUsersByRole(
  role?: 'Teacher',
): Promise<ListUsersResponse> {
  return listUsers({ role, limit: 100 });
}

/**
 * The two roles BR-R03 allows a `User` to be promoted to (APIS §10.13). No
 * other transition exists on this endpoint — there is no demotion path.
 */
export type PromotableRole = 'Teacher' | 'Supervisor';

export interface PromoteUserRoleResponse {
  data: UserListItem;
}

/**
 * `PATCH /users/{id}/role` (API-052). Rejects with `ApiError` carrying
 * `SOURCE_ROLE_NOT_USER` (422) when the target no longer holds `role=User`
 * and `CANNOT_PROMOTE_SELF` (403) for the Admin's own account.
 */
export async function promoteUserRole(
  userId: string,
  role: PromotableRole,
  scope?: import('../auth/types').SupervisorScope,
): Promise<PromoteUserRoleResponse> {
  return apiClient.patch<PromoteUserRoleResponse>(`/users/${userId}/role`, {
    role,
    ...(scope && { supervisor_scope: scope }),
  });
}

export interface RegistrationReview {
  existing_student: boolean;
  memorization_direction: 'forward' | 'reverse';
  birth_date: string;
  phone_number: string;
  occupation: string;
  country_code: string;
  city: string;
  old_coverage: string[];
  program_coverage: string[];
}
export function reviewRegistration(id: string) {
  return apiClient.get<RegistrationReview>('/onboarding/' + id);
}
export function setStudentArchived(
  id: string,
  membership_id: string,
  group_id: string,
  archived: boolean,
) {
  return apiClient.patch('/onboarding/' + id + '/archive', {
    membership_id,
    group_id,
    archived,
  });
}
export function placeStudent(user: UserListItem, group: string) {
  return apiClient.patch<{ membership_id: string }>(
    '/onboarding/' + user.id + '/group',
    { group_id: group, from_group_id: user.group?.id },
  );
}
