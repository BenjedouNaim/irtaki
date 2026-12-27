import { apiClient } from './client';

export type MembershipState = 'Active' | 'Terminated';

export interface RosterEntryUser {
  id: string;
  full_name: string | null;
  gender: string | null;
}

export interface RosterEntry {
  id: string;
  user: RosterEntryUser;
  started_at: string;
  state: MembershipState;
}

export interface GetGroupMembershipsResponse {
  data: RosterEntry[];
}

export async function getGroupMemberships(
  groupId: string,
  queryParams?: { as_of?: string },
): Promise<GetGroupMembershipsResponse> {
  const endpoint = `/groups/${groupId}/memberships`;
  if (queryParams && queryParams.as_of !== undefined) {
    return apiClient.get<GetGroupMembershipsResponse>(endpoint, {
      params: { as_of: queryParams.as_of },
    });
  }
  return apiClient.get<GetGroupMembershipsResponse>(endpoint);
}

/**
 * API-025 `GET /memberships/mine` resource (APIS §10.6): the Student's own
 * Active membership with its group — `404 NOT_FOUND` when none is active.
 */
export interface OwnMembershipGroupDto {
  id: string;
  name: string;
  /** ISO-8601 day of week, 1 = Monday … 7 = Sunday (DBD DB-CHK-20). */
  recitation_day: number;
}

export interface OwnMembershipDto {
  id: string;
  group: OwnMembershipGroupDto;
  started_at: string;
  state: 'Active';
}

export interface OwnMembershipResponse {
  data: OwnMembershipDto;
}

/**
 * Fetches the caller's own Active membership (Student only, API-025) and
 * unwraps the APIS §9.1 envelope. Errors surface as `ApiError` unchanged.
 */
export async function getMyMembership(): Promise<OwnMembershipDto> {
  const response =
    await apiClient.get<OwnMembershipResponse>('/memberships/mine');
  return response.data;
}
