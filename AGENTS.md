# AGENTS.md — Irtaki

This file orients any coding agent working in this repository. It follows the same rule every document in `docs/` follows: **it introduces no new business rule, contract, or decision.** It only synthesizes and points to authority that already exists. If anything below ever conflicts with `docs/`, the doc wins — fix this file, don't trust it over the source.

If you (the agent) find this file inaccurate after a change you made, correct it in the same PR. Don't let it drift.

---

## Student archive (2027-01-02)

Supervisors can archive students within their scope from المستخدمون.
GET /users?view=archived lists archived students separately from الطلبات.
PATCH /onboarding/:id/archive removes the student from the active roster or
restores the same membership to a selected active حلقة of the same gender,
including the previous one. Preserve any supervisor role, activity, attendance
and memorization history. Archived history is read-only for supervisors.
This flow is distinct from legacy membership termination and account deletion.

## Approved memorization corrections (2026-12-30)

Students can edit both old and program memorization from التقدّم using the
onboarding selectors. GET /me/activities returns the current ranges and a
revision. Student-only PATCH /me/activities/coverage saves both sets and
the memorization direction together. Supervisors use the same editor from
student progress via GET and PATCH /memberships/:id/activities/coverage for
active students within their gender scope. Teachers remain read-only.
Direction changes are dated with the correction to preserve earlier assignments.
Progress and today's unfinished assignments update on save. The new revision
cycle starts today. Preserve completed portions, recorded session times, earlier
history, attendance and membership. Corrections saved under the earlier
next-day rule retain their original effective dates. Earlier completions must not reintroduce removed verses.

## Approved workflow cleanup (2026-12-27)

The current workflow supersedes the historical references below. Onboarding and
roster assignment replace join requests and open/closed enrollment. A حلقة needs
a teacher and can operate without an assistant. Student activities, memorization
sessions and teacher attendance replace the legacy daily and weekly report
flows, commitment scores and at-risk tracking. Audit and recovery screens are
retired. Preserve historical records. Payment tracking and reminders are
deferred. Only the membership removal notification (N-08) remains active.
Supervisor (مشرف) replaces Admin and Assistant. Its Male, Female or Both
scope covers all current and future users and حلقات of the relevant gender.
Only مشرف الجميع (Both) can grant supervision to an onboarded account and
must select a scope explicitly. A Student or Teacher may also supervise.
Student and Teacher remain mutually exclusive. The shared profile switches
between authorized roles. Only completed accounts without a role appear in
الطلبات. Never infer access from a group assignment.
The supervisor tabs are الحلقات, الطلبات, المستخدمون and الدفع (the shared
payment placeholder). Within their scope supervisors can review registrations,
assign and transfer students, and read group activity, student progress and
current or past attendance. Attendance editing remains teacher-only. These
read permissions supersede the teacher-only GET restrictions below.
The previous Admin migrates to Both. No assistant assignment remains.

## Approved notification transport transition (2026-11-01)

The user approved replacing Expo Push Service/EAS with direct Firebase Cloud
Messaging for Android and iOS. Firebase manages the APNs connection; the backend
has one FCM sender. All eight events, recipients, schedules, preferences and
suppression rules remain unchanged. The user also explicitly approved static
generic Arabic notification title/body text for OS display while the app is
closed. Application data remains exactly `{eventType, resourceId}`; no personal
data, report contents, scores or payment amounts may be sent.

`backend/README.md` and `mobile/README.md` document setup. Update only the
`.env.example` templates; deployment credentials are supplied by the user.
Baseline Expo transport/build statements and the strict data-only-envelope
wording in `docs/SA.md`, `docs/TS.md`, and `docs/SAS.md` are superseded by this
approval. Specification reconciliation is a separate flagged documentation task;
do not edit those specifications as a side effect of this implementation.

## Approved Android force-update mechanism (2026-12-02)

The user approved Android-only force updates using Firebase Remote Config, with
`min_android_version` as the minimum supported native store version. The app
blocks navigation with an Arabic Google Play redirect screen below that minimum.
When Remote Config is unreachable, use its last activated policy; if none is
available, allow access. The application sends no account or domain data to
Remote Config and disables Analytics collection. This is an explicitly approved
addition to the baseline screen inventory; no new backend endpoint is needed.
Release operation is documented in `mobile/README.md`. OTA is a separate task.

## Approved Android OTA update mechanism (2026-12-04)

The user approved xprem control-plane mode hosted separately in Coolify at
`https://ota.irtaki.chrigui.dev`, with local persistent bundle storage and its
own PostgreSQL database. The app uses the SDK-compatible `expo-updates` client
and verifies signed manifests against xprem's public certificate. Compatible
updates are checked at startup/foreground and immediately applied by reloading
JS after download; when inactive, reload on next foreground. Network failures
must not block the app and the mandatory Google Play update gate takes priority.
No device telemetry/Observe integration is approved. GitHub Actions publishes
Android updates to the `production` branch after successful mobile CI on `main`,
after the deployment is configured and publication explicitly enabled. Native
changes require a higher app and Android build version (new Google Play build);
OTA cannot change native dependencies. Deployment is managed outside this
repository in Coolify; see `mobile/README.md` for release operation. Baseline EAS pipeline references
remain reference-only pending separately approved reconciliation.

## Approved authentication transition (2026-12-05)

Ayoub approved Google-only sign-in via standard Firebase Authentication, with
Firebase-managed sessions. Android/Play Store is the current distribution target;
Sign in with Apple is deferred until an iOS distribution decision. Start with a
fresh database; no existing account migration or data deletion is authorized by
the implementation itself. Firebase's US authentication-data processing was
accepted as an architectural exception, subject to the required legal confirmation;
all Irtaki profiles, roles, and business data stay in the Tunisian PostgreSQL.

Replace API-001…006 with `POST /auth/google` (verified Firebase ID token,
optional timezone; returns the local profile), retaining the other API identifiers.
Firebase manages session persistence and renewal. The backend verifies provider
tokens, including revocation, and maps the unique Firebase UID to its own UUID
and current database role; never link accounts by email or trust provider role
claims. The single Admin is still provisioned at installation, using an explicitly
chosen verified Google UID by an operator. The other role transitions and all
application business rules remain unchanged. Remove password credentials,
password reset, Mailgun and the custom auth token table/session infrastructure.
Existing spec statements about email/password, JWT, Mailgun, screen counts and
endpoint counts are superseded; specification reconciliation is a separate flagged
documentation task.

## Approved onboarding transition (2026-12-05)

Ayoub approved replacing the public User Home/group discovery onboarding with
an existing-student-first flow. The physical program already operates; its
roster is linked by canonical international phone number to an existing group.
CSV import and administration-side registration review are separate future tasks.
An unclaimed match on the existing-student path activates a membership directly
on final submission (no SMS/OTP or assistant approval, explicitly accepted by
Ayoub); the claim is permanent and atomic with the membership, role and initial
program coverage. A previously claimed phone cannot be claimed again. An
unmatched existing student, or anyone selecting new registration (even if the
number matches), records a registration and remains User. Staff candidates
complete onboarding before Admin promotion; the installation Admin is provisioned
separately. Existing group validity/gender rules remain in force; the membership
start date is the onboarding completion date. No payment change is included.

Onboarding requires first name, last name, gender, birth date, international
phone number (Tunisia default), occupation, country (Tunisia default), and free
text city. The approved order is path → phone → identity → occupation/location →
old memorization → program memorization (existing path only). The two inclusive
ayah-interval sets are disjoint and can be empty. Complete hizbs are quick
selections; arbitrary ayah ranges update the same grid; a partial hizb is
read-only detail plus clear-this-hizb. Overlap is rejected, not silently
subtracted. Only program coverage seeds the live membership's progress. No
Tajweed questionnaire, minimum five hizbs, program-goal selection, fee consent,
resume persistence or standalone student success page. Users without a matched
membership see a registration-recorded status; activated students go straight
to their dashboard. The old join-request admin/assistant workflow remains for
separate reconciliation during the administration task; it is no longer the
mobile onboarding entry. The approved design uses the established RTL theme,
continuous unlabeled progress and a shared range picker.

The new `/onboarding` status, phone-check and completion contracts supersede the
old user-facing registration/group-application journey; spec reconciliation is
separate and the existing documents under `docs/` remain untouched.

## Approved student activity and revision transition (2026-12-06)

Ayoub approved replacing student daily/weekly report submission with three
independent current-day activities: memorization, recent revision, rotating
revision. No submission, finalization, overdue reminders/penalties, time
entry, repetition/tafsir checks, attendance entry or student history is in
scope. Students can edit the current memorization portion as described below;
previous dates are read-only. Recitation day hides memorization but revision
continues. Teacher activity monitoring and attendance are deferred. Existing
legacy staff reporting is not redesigned in this task. The student payment
tab is temporarily a coming-soon screen; existing payment tracking, APIs and
staff workflows are retained for later use.

Onboarding ends with a required `memorization_direction` (`forward` / `reverse`)
and both computed next-range previews. Reverse means reverse **surah** order,
never reverse ayahs within a surah. Suggested daily memorization is close to
half a page, skips old and already-program memorization, stops before a covered
ayah or surah boundary. Before completing الحفظ, students can choose a surah
and both ayahs within one contiguous unmemorized portion. After الحفظ only
the ending ayah is editable. Unfinished selections carry over, and suggestions
continue after the last completed portion in the chosen surah order.
New coverage contributes
to revision beginning tomorrow. Current membership coverage is projected
atomically from the onboarding baseline and recorded completed memorization.

Approved reference: retain Qālūn **العد المدني الأخير (6214 ayahs)**, with
Tunisian mushaf page boundaries, not King Fahd pagination. Numeric source and
verification details: `backend/seed/quran/TUNISIAN_PAGINATION.md`.
Review cycles start immediately on activation, advance every calendar day,
and follow the center's approved table (program hizbs: ≤4 → 1 day, ≤10 → 2,
≤20 → 3, ≤30 → 4, ≤45 → 5, >45 → 6). At the beginning of a cycle, take the
latest roughly ten pages of program memorization by chronology (initially by
onboarding direction). Recent coverage grows through the cycle with new
memorization, and the remaining frozen rotating portions are always in Quran
order, approximately equal pages, preferring a surah boundary within four
pages. Old memorization is excluded. Revision is all-or-nothing per portion.
The cycle is computed on demand from dates and activity history; no generated
report or new scheduled job. Student home combines today's three activities;
the cycle view is read-only; shared range details and rule-table help use native sheets;
progress is a read-only 60-hizb grid with separate old/program coverage.

`POST /onboarding/memorization-preview`, `GET /me/activities`, and
`PATCH /me/activities` are explicitly approved additions. The prior report
routes and requirements are superseded for activity-model students, and old
mobile deep links redirect to home; legacy staff/recovery implementation is
retained pending the future teacher task. Production reset is a separate
operator action, retaining Quran reference data and the Google Play reviewer
fixtures; the reviewer direction must be set explicitly before release.
Specification reconciliation is a separate flagged documentation task.

## Approved teacher monitoring transition (2026-12-07)

Ayoub approved a read-only monitoring experience, without attendance management,
grading, penalties, generated reports, or activity scores. Teacher home lists
assigned active حلقات with name, recitation day and the number of active students
who completed onboarding (not unclaimed roster links). Sort by nearest upcoming
recitation day, including today, using Africa/Tunis calendar dates. Group detail
shows the current recitation-anchored week and each student's completed/expected
counts for memorization, recent revision and rotating revision; exclude future,
pre-membership and unassigned activity dates from denominators. If no activity is
assigned, show a dash, not a failing score. Student detail has النشاط and التقدّم
tabs; activity history shows daily portions and read-only completion, with prior
week navigation bounded by membership start. Day detail displays all exact ranges
using the student card language. Progress reuses the current 60-hizb grid and
old/program coverage. The teacher's calendar is Tunisia time; student activity
records remain in their existing local date system.

The Teacher branch of `GET /me/dashboard` is replaced with a simple directory;
`GET /groups/{id}/activities` and `GET /memberships/{id}/activities?week_offset=N`
are newly approved Teacher-only read contracts, scoped to assigned active groups
and onboarded active memberships. Historical portions are derived from the existing
onboarding baseline and chronological activity records; no new tables or generated
reports. Legacy teacher report routes redirect to student monitoring; shared legacy
staff/recovery and enrollment API implementations remain for the separate
administration reconciliation. No production data change is authorized by this work.

## Approved memorization session tracking (2026-12-20)

Ayoub approved separate same-day **الحفظ** and **التكرار 50 مرة في مجلس واحد**
for one editable ayah range. Repetition unlocks after memorization. Finishing
both credits coverage and the teacher’s single weekly memorization count.
The new coverage joins revision tomorrow. An unfinished edited range returns
on the next memorization day with both tasks open again. Editing the last
ayah today preserves the current repetition count.

Both tasks support a timer and manual start/end entry. Timed duration excludes
manual pauses. The timer continues through screen lock and app switching.
Pausing preserves count and time. The 50th tap completes
repetition automatically and returns to student home. Manual completion is
available throughout the session. Completed times are immutable. The teacher
can see both tasks’ start, end, and duration in the read-only day detail.
Existing memorization remains credited and earlier repetition and timing are
shown as unrecorded. The existing activity API is extended with completion
timing and repetition. Android can receive this change through the existing OTA
runtime. Specification reconciliation is separate.

## Approved daily WhatsApp sharing (2026-12-20)

The student can open WhatsApp from **ورد اليوم** with a prepared Arabic
message even when no activity is complete. The student selects the existing
حلقة and sends the message in WhatsApp. The draft includes the date, the
student’s name with the appropriate gender label, and each assigned activity
with ✅ or ❌, its ayah ranges where applicable, and any recorded memorization
and repetition times and duration. On recitation day, **اليوم يوم التسميع**
replaces the memorization, repetition, and tafsir sections. Revision timing is
omitted. The app assembles the text from the existing activity and
profile responses. Android can receive this feature through the existing OTA
runtime.

## Approved student history and weekly attendance

The student’s **السجلّ** is a read-only tab beside **الرئيسية**, using the
teacher’s activity week and day views. Students can browse back to the week
their membership started. **حضور التسميع** displays their own recorded
**حاضر** or **غائب**, or **لم يُسجّل الحضور** while there is no saved entry.
The week follows the group’s recitation schedule in Africa/Tunis. Activity
records continue to use the student’s local dates. The Student-only
`GET /me/activities/history?week_offset=N` reads the current membership and
its attendance, independently of legacy student-confirmed weekly reports.
Both student and teacher week views show completion counts for memorization
and repetition together, recent revision, and rotating revision, using days
with a due assignment. Each column shows estimated Tunisian mushaf pages for
completed portions. A revision portion done on multiple days contributes on
each completed day. Optional tafsir stays in day detail.
The daily memorization card shows the selected ayah range's page estimate. The
range editor uses the same estimates and updates as the ending ayah changes.

Teachers open roll call from the week card in their assigned active حلقة.
The group and roll-call views both navigate weeks within the onboarded roster’s
membership history. Roll call lists those students alphabetically and excludes
anyone whose membership started after the selected week. Saving the full roster
records checked students as present and unchecked students as absent in one
transaction. Teachers can record or correct previous weeks. Each entry represents
the group’s week even if the session or an individual student’s recitation moves
to a different day. No per-student recitation date is recorded. Teacher-only
`GET /groups/{id}/attendance?week_offset=N` reads a week, and
`PUT /groups/{id}/attendance` saves the roster against its explicit `week_start`.

## Approved optional daily tafsir

The memorization card includes an optional **التفسير** task. Students can
mark or unmark it for today through the existing activity API. Opening the
reader is independent of marking it complete. Its status appears in the
WhatsApp draft and in the student and teacher’s read-only day details. It
does not count toward memorization credit or weekly totals.
**اقرأ التفسير** opens QuranEnc’s edition of
**المختصر في تفسير القرآن الكريم** at the first ayah of today’s **الحفظ**.
On days without a memorization assignment, the card and link are absent.
Irtaki maps the ayah from Madani-last to the reader’s Kufan numbering using
the first shared word. If that word falls inside the reader’s ayah, open the
ayah containing it. Students can continue reading on the external site.
The link uses the current memorization assignment and the existing Android
OTA runtime.

## 1. What Irtaki Is

A mobile app for managing **one** Quran memorization center in Tunisia — enrollment, group management, daily/weekly reporting, performance tracking, offline payment tracking. Single-tenant by design (no multi-center support — see §13). Data must legally stay in Tunisia; this is why hosting is self-hosted Tunisian VPS, not a foreign cloud (see §8).

Product owner: **Naim**. Team: 2–3 people, no fixed role split — everyone touches backend, mobile, and QA.

## 2. Non-Negotiables

1. **This is not a green-field project.** Every business rule, entity, endpoint, screen, and architectural decision already exists in `docs/`. Your job is implementation, not design.
2. **If something seems missing, ambiguous, or contradictory — stop and ask.** Do not infer, do not assume the "obviously sensible" behavior, do not silently fill a gap. A wrong guess here is worse than a blocked task.
3. **Never invent a feature** because it's common or "would be nice" — no chat, no online payments, no AI, no gamification, no admin features beyond what §13 lists as in-scope. See §13's full exclusion list.
4. **Conflict between two docs → the later, more specific one wins**, and this is logged, not silently picked. Precedent: `APIS.md` overrode `DBD.md` on `groups.name` uniqueness (TSQ-01/APIQ-05). If you find a new conflict, flag it the same way — don't resolve it yourself in code.
5. **`docs/` is reference-only.** Don't edit the 8 spec docs, the Development Plan, or the Bootstrap doc as a side-effect of feature work. A doc correction is its own explicit, flagged action.

## 3. Source of Truth Map

All in `docs/`, in dependency order — each was built on top of the ones before it:

| Doc | Covers | Read this before touching... |
|---|---|---|
| `SRS.md` | Requirements, actors, scope, business rules | Anything — start here if unsure what a feature is *for* |
| `SAS.md` | Full requirements catalogue, FR/BR/UC list | Any specific business rule's exact wording |
| `DMS.md` | Domain entities, aggregates, invariants, domain events, lifecycles | Domain layer code in any module |
| `DBD.md` | Full ERD, all 19 tables, constraints, indexes | Any migration or query |
| `SA.md` | System architecture, ADRs, module boundaries, deployment | Cross-module calls, infra choices, "can I add a dependency" |
| `APIS.md` | All 54 endpoints, request/response contracts, error codes | Any controller/DTO |
| `UF.md` | All 35 screens, component inventory, states, RTL/a11y rules | Any screen/component |
| `TS.md` | Tech stack decisions, project structure, testing strategy, coding conventions | Setup/tooling questions, "what test do I write" |
| `Irtaki-Development-Plan.md` | Epics, features, task breakdown, dependency graph, milestones | "What's next and why" |
| `Irtaki-Repo-Bootstrap.md` | Repo/CI/branch setup (historical — Sprint 0 is done) | Only if repo config itself needs to change |

## 4. Tech Stack (exact — do not substitute)

| Layer | Choice |
|---|---|
| Mobile | React Native + Expo + TypeScript |
| Backend | NestJS + TypeORM + PostgreSQL |
| Auth | Google Sign-In via Firebase Authentication; local roles and business identity |
| Email | None (password recovery is managed by Google) |
| Push | Direct FCM (Android/iOS); Firebase manages APNs |
| Hosting | Self-hosted Tunisian VPS pair, **Coolify** as deployment platform (data-residency requirement — not swappable for a foreign PaaS) |
| Backups | MinIO on a second VPS |
| API style | REST/JSON, URI-versioned, 49 legacy endpoints plus onboarding status, phone check and completion (catalogue reconciliation deferred) |
| VCS | GitHub, manual issue creation (no automation tooling beyond CI) |

Don't add a new major dependency (state library, ORM, alternate DB, etc.) without checking `SA.md`/`TS.md` first — if it's not there, it wasn't decided, which per §2.2 means: ask, don't assume.

## 5. Repository Layout

```
backend/src/modules/{identity,groups,enrollment,memberships,reports,
                      progress,performance,payments,notifications,administration}/
  each with: presentation/ application/ domain/ infrastructure/
backend/{migrations,seed,test}/
mobile/src/features/{auth,dashboard,groups,joinRequests,membership,
                      dailyReports,weeklyReports,performance,payments,
                      progress,notifications}/
mobile/src/features/{shared,navigation}/
docs/            ← read-only reference, see §3
.github/         ← workflows, issue/PR templates, CODEOWNERS
```

Ten backend modules, eleven mobile feature folders — matches the Development Plan's Epic structure 1:1 (§6 of the Development Plan).

## 6. Domain Cheat Sheet

Quick recall only — treat every row as a pointer, not the full definition. Exact thresholds, validation rules, and edge cases live in `DMS.md`/`SAS.md`; don't implement from memory of this table alone.

| Concept | One-line meaning | Full detail |
|---|---|---|
| Roles | Admin, Teacher, Assistant, Student, User (User = not yet a Student) | `DMS.md`, `SRS.md` |
| Riwaya | **Qālūn ʿan Nāfiʿ** — confirmed, not Hafs. Affects ayah/hizb reference data | `Irtaki-Development-Plan.md` §16, F-FND-06 |
| Ahzab / Hizb | Quran division units used for group specialization and progress tracking | `DMS.md` |
| Soft delete | Records are never hard-deleted; recovery views exist for Admin | `DBD.md`, `DMS.md` |
| Memorization coverage | Modeled as **interval sets**, not simple counters — supports forward/backward/skipped-order memorization | `DMS.md` DS-05 |
| CommitmentScore | Derived performance metric, not stored directly | `DMS.md`, `TS.md` DS-03 |
| PaymentCycle | Fixed 30 TND / 3-month cycle, **offline tracker only** — no payment processing | `SRS.md`, `DMS.md` DS-06 |
| DayClassification | Categorizes each day for weekly-metric calculation | `DMS.md`, `TS.md` §22 |
| Daily report types | Normal, Absent, Revision — conditional fields per type | `SRS.md`, `APIS.md` API-030 |
| Weekly report | Auto-calculated (6 metrics), Student-confirmed, then immutable | `TS.md` §22, DS-02 |
| Revision Period | Has its own lifecycle, distinct from a single daily report | `DMS.md` |
| At-risk predicate | 3 consecutive **expected** days with no report — excused absences break the streak | `DMS.md` DS-04 |
| Join Request / Membership | Two-entity lifecycle: Pending → Accepted (atomic, creates Membership) or Rejected | `DMS.md` ST-03/ST-04, DS-01 |

## 7. Architecture Pattern

Every backend module follows the same four-layer split — don't collapse layers "to move faster":

```
presentation/    → controllers, DTOs (transport validation)
application/     → use cases, orchestration (calls domain + infrastructure)
domain/          → entities, value objects, invariants, domain events (no I/O)
infrastructure/  → repositories, external adapters (Firebase Auth, FCM, TypeORM)
```

Entities ≠ database tables — domain modeling is a separate concern from schema design (`DMS.md` vs `DBD.md` are deliberately separate documents). Don't let a table's shape dictate a domain object's shape or vice versa.

Cross-module communication is **event-based**, not direct service calls, per `SA.md` §11 — e.g., Notifications subscribes to events from Groups/Enrollment/Reports/Payments, it is never called into directly.

## 8. Key ADRs You Must Not Casually Override

| ADR | Decision | Why it matters if you "simplify" it |
|---|---|---|
| Data residency | Self-hosted Tunisian VPS, not foreign cloud | Legal requirement, not a preference |
| Coverage model | Interval sets, not a simple percentage counter | A counter can't represent out-of-order or partial re-memorization |
| Report immutability | Enforced at the **DB trigger** level (BR-21/22) | App-layer-only enforcement is a silent integrity hole — a missed check elsewhere won't catch it |
| Join-request accept (DS-01) | One atomic transaction: Membership + role change + coverage seed | Splitting this across separate calls risks a half-committed state |
| Notification degradation | FCM failure must **never** block the triggering request | A notification is best-effort; the underlying action (e.g. submitting a report) must always succeed independently |
| Dashboard aggregation | `GET /me/dashboard` is one call, fanning out server-side | Don't let it regress into the mobile client making 6 separate calls |

## 9. Git / Commit / PR Conventions

- **Branching:** trunk-based off `main`. `feat/...`, `fix/...`, `refactor/...`, `test/...`, `docs/...`, `chore/...`
- **Commits:** Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`)
- **Merging:** PR → squash-merge only. No direct commits to `main`. No `develop` branch.
- **Branch protection — currently Phase A (solo):** CI must pass, no force-push, but no required approval count yet, so self-merge is fine for now. **Phase B triggers the moment a second person's GitHub account is added** — required-approval count goes to 1, `CODEOWNERS` gets their username, self-merge stops being available to anyone. If you're an agent working after that point, check `CODEOWNERS` before assuming you can merge solo.
- **PR template** already enforces the Definition of Done checklist (§10) — don't skip filling it out.

## 10. Definition of Done

A feature isn't done until:

- [ ] Implements the spec exactly — no silent scope addition or reduction
- [ ] Domain rules enforced at the **domain layer**, not just DTO validation
- [ ] API contract matches `APIS.md` exactly — method, status codes, error shape
- [ ] UI matches `UF.md`'s screen spec and shared component inventory
- [ ] All four validation layers present where applicable: transport, application, domain, database
- [ ] Authorization tested for every relevant role×resource combination, **including at least one negative test**
- [ ] Error states handled per `UF.md` §24 — no raw error, no stack trace, reaches the mobile UI
- [ ] Unit + integration + security tests pass
- [ ] Migrations (if any) reviewed, apply cleanly on a fresh database
- [ ] Traceability updated if this feature adds/closes a row in the Development Plan's tables

## 11. Testing Requirements

| Level | Tooling | Notes |
|---|---|---|
| Unit | Jest | Domain entities/VOs — no I/O |
| Integration | Jest + Supertest, **real Postgres via Docker** | Not SQLite, not mocks — DB triggers and partial unique indexes are Postgres-specific and won't be validated by a lighter substitute |
| API/Contract | Jest + Supertest | Every endpoint in `APIS.md` |
| Authorization | Jest + Supertest, parameterized | Positive + negative per role, every protected endpoint |
| Mobile component | Jest + RNTL | Mocked API client |
| Concurrency | Jest, simulated near-simultaneous requests | Named hazards: group-name race, join-request accept race, group archive race, duplicate daily report, duplicate payment cycle |
| E2E (Detox) | **Not in MVP** — Post-MVP (TDR-04) | Don't add it preemptively |

Security checklist to verify per endpoint, not just at the end of the project: `@Roles()` correctness, scope/IDOR guard, mass-assignment stripping (DTOs are allow-list, not the raw entity), rate limiting on `/auth/*` and `/join-requests`, no error-envelope leakage.

## 12. The Working Loop

1. Pick the next open GitHub Issue in the current milestone (GitHub is the live source of truth for "what's next" — not this file).
2. Branch off `main`.
3. Work the issue's checklist top to bottom, committing per checkbox.
4. Push, open PR against the issue, fill out the DoD template.
5. CI must pass. Fix and push again if not.
6. Merge (see §9 for solo-vs-team merge rules). Issue auto-closes.
7. When a milestone (Epic) hits 100%, the *next* Epic's Feature issues get created then — not earlier. Issue titles come from the Development Plan §8 Feature Catalogue; don't invent new ones.

## 13. What NOT to Build

Explicitly out of scope — do not implement even if it seems like an obvious improvement:

Online payment processing · offline mode / local sync · in-app recitation, audio, or video · Teacher grading/correction · multi-center or multi-branch support · group capacity limits · report editing or deletion after submission · chat/messaging · any notification beyond the 8 named events · any screen not in the approved screen catalogue · any endpoint not in the approved API catalogue.

Deliberately deferred to Post-MVP — don't build early "since you're in the area": payment correction/reversal (TDR-01), staff-reassignment history (TDR-02), notification log retention policy (TDR-03), Detox E2E (TDR-04), coverage point-in-time snapshots, read replicas/materialized dashboards, role sub-typing.

Don't casually change, while "cleaning up" nearby code: the 30 TND / 3-month payment cycle values, the 3-consecutive-day at-risk threshold, the six weekly-metric formulas, the CommitmentScore weighting — these read like tunable constants but are specified business values.

## 14. When You Hit a Spec Gap

This has happened before in this project and has a house style: don't resolve it silently in code. Post a comment on the relevant GitHub issue (or the PR, if you're mid-implementation) describing exactly what's missing or contradictory, tag Naim, and wait. **ISS-14** (end-of-month payment-cycle arithmetic) is the worked example of that process running its course: it was logged rather than guessed, and issue **#107** (F-PAY-01) carries Naim's resolution — *clamp to the last valid day of the target month*, the option `SAS.md` §18.5, `DBD.md` §34 and `TS.md` §25 already recommended — which `DS-06` implements. Note the docs themselves still register ISS-14 as "not yet formally confirmed by the Product Owner" (`Irtaki-Development-Plan.md` §7 EPIC-07 / §24 / §25, `TS.md` §51, `SAS.md` §29); closing those register entries is a doc correction, which per §2.5 is its own explicit, flagged action and not a side-effect of feature work. Anything still unresolved gets the same treatment — logged, not guessed.

## 15. Current Repo / Team State (snapshot — verify against GitHub, don't trust this going stale)

- Repo: `BenjedouNaim/irtaki`, private
- Team: solo (Naim) as of Sprint 0 — branch protection Phase A active
- Sprint 0 (repo bootstrap) is complete
- Riwaya (TSQ-10) is resolved: Qālūn ʿan Nāfiʿ

## 16. Quick Reference — Where to Look

| Question | Answer lives in |
|---|---|
| "What does this business rule actually say?" | `SAS.md` or `SRS.md` |
| "What's the exact API contract?" | `APIS.md` |
| "What does this screen need to show?" | `UF.md` |
| "What table/column/constraint?" | `DBD.md` |
| "Why was it built this way?" | `SA.md` (ADRs) |
| "What's next, and what does it depend on?" | `Irtaki-Development-Plan.md` |
| "What test do I need to write?" | §11 above, or `TS.md` §34–36 |
| "Is this in scope for MVP?" | §13 above, or Development Plan §4 |

---

*This file describes how to work in this repository. It does not track what's currently being worked on — that's GitHub Issues and Milestones.*
