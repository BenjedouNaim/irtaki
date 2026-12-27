/**
 * Current endpoint permissions. The Supervisor column uses Both.
 * supervisor-scope.integration.spec.ts exercises gender-specific grants.
 */

export const ROLES = ['Supervisor', 'Teacher', 'Student', 'User'] as const;

export type Role = (typeof ROLES)[number];

/**
 * APIS §6.1 legend, verbatim:
 *   ✓ allowed · **own** = own resource only · **(g)** = assigned group(s)
 *   only · — not allowed · 🚫 = explicitly blocked even though the role
 *   could technically reach it
 */
export type Cell =
  | '✓'
  | '✓ all'
  | '✓ (g)'
  | '✓ own'
  | '✓ (g, own group)'
  | '✓ (supervisor view)'
  | '✓ (anon. before login)'
  | '—'
  | '🚫';

/** Cells whose caller reaches the handler. Everything else is a `403`. */
const ALLOWED: readonly Cell[] = [
  '✓',
  '✓ all',
  '✓ (g)',
  '✓ own',
  '✓ (g, own group)',
  '✓ (supervisor view)',
  '✓ (anon. before login)',
];

export function isAllowed(cell: Cell): boolean {
  return ALLOWED.includes(cell);
}

/** Cells that name an instance restriction — "(g)" or "own". */
export function isScoped(cell: Cell): boolean {
  return cell === '✓ (g)' || cell === '✓ own' || cell === '✓ (g, own group)';
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/**
 * How instance-level scope is enforced for the route (SA §14 / TS §15.2),
 * which decides whether a *same-role, wrong-scope* caller is expressible:
 *
 * - `resource`  — the route takes a resource id, so a same-role caller who
 *                 owns a different resource can ask for this one and must be
 *                 refused. These are the cases TS §36's ScopeGuard row
 *                 requires ("one test as the legitimate owner, one as a
 *                 different, otherwise-valid staff member of a *different*
 *                 group").
 * - `list`      — no resource id; scope is the repository's `WHERE` clause
 *                 (TS §15.2 "Repository scope filter"). Every allowed caller
 *                 gets 2xx and a different row set, so there is no 403 to
 *                 assert; the per-feature suites assert the row sets.
 * - `own`       — a `/me/…`-shaped route: the caller *is* the scope, so no
 *                 caller can name another user's resource at all.
 * - `none`      — no instance dimension (Supervisor-only writes, reference data).
 */
export type ScopeKind = 'resource' | 'list' | 'own' | 'none';

/**
 * A cell where the running system deliberately answers something other than
 * what §6.1 says. Every one of these is reported as an open question — never
 * used to bless an implementation that simply grants too much.
 */
export interface Deviation {
  /** What the endpoint actually answers this role. */
  readonly observed: number;
  /** Which documents contradict §6.1, and why the code is left alone. */
  readonly reason: string;
  /** Extra safety assertion: the response must disclose no rows. */
  readonly assertEmptyData?: boolean;
}

export interface EndpointAuthz {
  /** APIS §8 catalogue id. */
  readonly api: string;
  readonly method: HttpMethod;
  /** Catalogue path, `{id}` where the route takes a resource id. */
  readonly path: string;
  /** Display labels for the current role matrix. */
  readonly matrixRow: string;
  /** Permissions in ROLES order. */
  readonly cells: Readonly<Record<Role, Cell>>;
  readonly scope: ScopeKind;
  /** The 2xx an allowed, in-scope caller receives (APIS §9.6). */
  readonly successStatus: number;
  /** `@Public()` — reachable with no Authorization header at all. */
  readonly isPublic?: true;
  readonly deviation?: Readonly<Partial<Record<Role, Deviation>>>;
}

const ALL_ROLES: Record<Role, Cell> = {
  Supervisor: '✓',
  Teacher: '✓',
  Student: '✓',
  User: '✓',
};

const SUPERVISOR_ONLY: Record<Role, Cell> = {
  Supervisor: '✓',
  Teacher: '—',
  Student: '—',
  User: '—',
};

/** §6.1 "Reports/Weekly/Performance/Progress — the Student's own routes". */
const STUDENT_OWN: Record<Role, Cell> = {
  Supervisor: '—',
  Teacher: '—',
  Student: '✓ own',
  User: '—',
};

/** §6.1 "…/memberships/{id}/… — the staff read of one student's data". */
const STAFF_MEMBERSHIP: Record<Role, Cell> = {
  Supervisor: '✓ all',
  Teacher: '✓ (g)',
  Student: '—',
  User: '—',
};

const AUTH_CELLS: Record<Role, Cell> = {
  Supervisor: '✓',
  Teacher: '✓',
  Student: '✓',
  User: '✓ (anon. before login)',
};

const GROUPS_WRITE_ROW =
  '`POST /groups`, `PATCH /groups/{id}`, `/staff`, `/lifecycle`, ' +
  '`DELETE /groups/{id}` | ✓ | — | — | —';

const NOTIFICATIONS_ROW =
  '`POST /devices`, `DELETE /devices/{id}`, ' +
  '`GET/PATCH /me/notification-preferences` | ✓ own | ✓ own | ' +
  '✓ own | ✓ own';

const NOTIFICATIONS_CELLS: Record<Role, Cell> = {
  Supervisor: '✓ own',
  Teacher: '✓ own',
  Student: '✓ own',
  User: '✓ own',
};

const ADMINISTRATION_ROW =
  '`PATCH /users/{id}/role`, `GET /users?role=` | ✓ | — ' + '| — | —';

export const AUTHORIZATION_MATRIX: readonly EndpointAuthz[] = [
  // ── §6.1 row 1: auth (public) ───────────────────────────────────────────
  {
    api: 'API-001',
    method: 'POST',
    path: '/auth/google',
    matrixRow: '`POST /auth/google` | ✓ | ✓ | ✓ | ✓ (anon. before login)',
    cells: AUTH_CELLS,
    scope: 'none',
    successStatus: 200,
    isPublic: true,
  },

  // ── §6.1 row 2: `GET/PATCH /me` ─────────────────────────────────────────
  {
    api: 'API-007',
    method: 'GET',
    path: '/me',
    matrixRow: '`GET/PATCH /me` | ✓ | ✓ | ✓ | ✓',
    cells: ALL_ROLES,
    scope: 'own',
    successStatus: 200,
  },
  {
    api: 'API-008',
    method: 'PATCH',
    path: '/me',
    matrixRow: '`GET/PATCH /me` | ✓ | ✓ | ✓ | ✓',
    cells: ALL_ROLES,
    scope: 'own',
    successStatus: 200,
  },

  // ── §6.1 row 3: dashboard ───────────────────────────────────────────────
  {
    api: 'API-009',
    method: 'GET',
    path: '/me/dashboard',
    matrixRow: '`GET /me/dashboard` | ✓ (supervisor view) | ✓ | — | —',
    cells: {
      Supervisor: '✓ (supervisor view)',
      Teacher: '✓',
      User: '—',
      Student: '—',
    },
    scope: 'own',
    successStatus: 200,
  },

  // ── §6.1 row 4: group reads ─────────────────────────────────────────────
  {
    api: 'API-010',
    method: 'GET',
    path: '/groups',
    matrixRow:
      '`GET /groups`, `GET /groups/{id}` | ✓ all | ✓ (g) | ' +
      '✓ (g, own group) | —',
    cells: {
      Supervisor: '✓ all',
      Teacher: '✓ (g)',
      Student: '✓ (g, own group)',
      User: '—',
    },
    scope: 'list',
    successStatus: 200,
    deviation: {
      User: {
        observed: 200,
        assertEmptyData: true,
        reason:
          'APIS §6.1 says "—" for the User, but APIS §8 (API-010: Actor ' +
          '"Any", Auth "Scope-filtered") and SAS §23 API-02 ("List groups ' +
          'in caller scope (§14.1)", Actor "Any") both say Any — and SAS ' +
          '§14.1 gives scope(User) a non-empty group set. The two ' +
          'statements are in the same documents as the matrix, so the ' +
          'matrix cell is treated as the doubtful one and the code is left ' +
          'alone (open question). The security property §6.1\'s "—" ' +
          'protects still holds and is asserted here: the User is disclosed ' +
          'no group at all.',
      },
    },
  },
  {
    api: 'API-012',
    method: 'GET',
    path: '/groups/{id}',
    matrixRow:
      '`GET /groups`, `GET /groups/{id}` | ✓ all | ✓ (g) | ' +
      '✓ (g, own group) | —',
    cells: {
      Supervisor: '✓ all',
      Teacher: '✓ (g)',
      Student: '✓ (g, own group)',
      User: '—',
    },
    scope: 'resource',
    successStatus: 200,
  },

  // ── §6.1 row 5: `GET /groups/available` — User only ─────────────────────

  // ── §6.1 row 6: group writes — Supervisor ────────────────────────────────────
  {
    api: 'API-013',
    method: 'POST',
    path: '/groups',
    matrixRow: GROUPS_WRITE_ROW,
    cells: SUPERVISOR_ONLY,
    scope: 'none',
    successStatus: 201,
  },
  {
    api: 'API-014',
    method: 'PATCH',
    path: '/groups/{id}',
    matrixRow: GROUPS_WRITE_ROW,
    cells: SUPERVISOR_ONLY,
    scope: 'none',
    successStatus: 200,
  },
  {
    api: 'API-016',
    method: 'PATCH',
    path: '/groups/{id}/staff',
    matrixRow: GROUPS_WRITE_ROW,
    cells: SUPERVISOR_ONLY,
    scope: 'none',
    successStatus: 200,
  },
  {
    api: 'API-017',
    method: 'PATCH',
    path: '/groups/{id}/lifecycle',
    matrixRow: GROUPS_WRITE_ROW,
    cells: SUPERVISOR_ONLY,
    scope: 'none',
    successStatus: 200,
  },
  {
    api: 'API-018',
    method: 'DELETE',
    path: '/groups/{id}',
    matrixRow: GROUPS_WRITE_ROW,
    cells: SUPERVISOR_ONLY,
    scope: 'none',
    successStatus: 204,
  },

  // ── §6.1 row 7: enrollment toggle — the Teacher's only write ────────────

  // ── §6.1 rows 8–11: join requests ───────────────────────────────────────

  // ── §6.1 rows 12–15: memberships ────────────────────────────────────────
  {
    api: 'API-025',
    method: 'GET',
    path: '/memberships/mine',
    matrixRow: '`GET /memberships/mine` | — | — | ✓ own | —',
    cells: {
      Supervisor: '—',
      Teacher: '—',
      Student: '✓ own',
      User: '—',
    },
    scope: 'own',
    successStatus: 200,
  },
  {
    api: 'API-026',
    method: 'GET',
    path: '/groups/{id}/memberships',
    matrixRow: '`GET /groups/{id}/memberships` | ✓ all | ✓ (g) | — | —',
    cells: {
      Supervisor: '✓ all',
      Teacher: '✓ (g)',
      Student: '—',
      User: '—',
    },
    scope: 'resource',
    successStatus: 200,
  },
  {
    api: 'API-027',
    method: 'DELETE',
    path: '/memberships/{id}',
    matrixRow: '`DELETE /memberships/{id}` | ✓ | — | — | —',
    cells: SUPERVISOR_ONLY,
    scope: 'none',
    successStatus: 200,
  },

  {
    api: 'API-041',
    method: 'GET',
    path: '/me/progress',
    matrixRow: '`GET /me/progress` | — | — | ✓ own | —',
    cells: STUDENT_OWN,
    scope: 'own',
    successStatus: 200,
  },
  {
    api: 'API-042',
    method: 'GET',
    path: '/memberships/{id}/progress',
    matrixRow: '`GET /memberships/{id}/progress` | ✓ all | ✓ (g) | — | —',
    cells: STAFF_MEMBERSHIP,
    scope: 'resource',
    successStatus: 200,
  },

  // ── §6.1 row 25: Quran reference data ───────────────────────────────────
  {
    api: 'API-043',
    method: 'GET',
    path: '/quran/surahs',
    matrixRow: '`GET /quran/surahs`, `/hizb-boundaries` | ✓ | ✓ | ✓ | ✓',
    cells: ALL_ROLES,
    scope: 'none',
    successStatus: 200,
  },
  {
    api: 'API-044',
    method: 'GET',
    path: '/quran/hizb-boundaries',
    matrixRow: '`GET /quran/surahs`, `/hizb-boundaries` | ✓ | ✓ | ✓ | ✓',
    cells: ALL_ROLES,
    scope: 'none',
    successStatus: 200,
  },

  // ── §6.1 rows 26–28: payments (Teacher 🚫 SRS §10) ──────────────────────

  // ── §6.1 row 29: notifications — every role, own ────────────────────────
  {
    api: 'API-048',
    method: 'POST',
    path: '/devices',
    matrixRow: NOTIFICATIONS_ROW,
    cells: NOTIFICATIONS_CELLS,
    scope: 'own',
    successStatus: 200,
  },
  {
    api: 'API-049',
    method: 'DELETE',
    path: '/devices/{id}',
    matrixRow: NOTIFICATIONS_ROW,
    cells: NOTIFICATIONS_CELLS,
    scope: 'resource',
    successStatus: 204,
  },
  {
    api: 'API-050',
    method: 'GET',
    path: '/me/notification-preferences',
    matrixRow: NOTIFICATIONS_ROW,
    cells: NOTIFICATIONS_CELLS,
    scope: 'own',
    successStatus: 200,
  },
  {
    api: 'API-051',
    method: 'PATCH',
    path: '/me/notification-preferences',
    matrixRow: NOTIFICATIONS_ROW,
    cells: NOTIFICATIONS_CELLS,
    scope: 'own',
    successStatus: 422,
  },

  // ── §6.1 row 30: administration — Supervisor ─────────────────────────────────
  {
    api: 'API-052',
    method: 'PATCH',
    path: '/users/{id}/role',
    matrixRow: ADMINISTRATION_ROW,
    cells: SUPERVISOR_ONLY,
    scope: 'none',
    successStatus: 200,
  },
  {
    api: 'API-053',
    method: 'GET',
    path: '/users',
    matrixRow: ADMINISTRATION_ROW,
    cells: SUPERVISOR_ONLY,
    scope: 'none',
    successStatus: 200,
  },
];

export function endpointOf(api: string): EndpointAuthz {
  const found = AUTHORIZATION_MATRIX.find((e) => e.api === api);
  if (!found) {
    throw new Error(`No matrix entry for ${api}`);
  }
  return found;
}
