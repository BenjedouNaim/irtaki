import { signInFixture } from '../shared/firebase-fixtures';
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import { AppModule } from '../../src/app.module';
import { MembershipTerminatedEvent } from '../../src/modules/memberships/domain/events/membership-terminated.event';
import { MembershipNotificationListener } from '../../src/modules/notifications/application/listeners/membership-notification.listener';
import type { PushPayload } from '../../src/modules/notifications/domain/push-payload';
import {
  PUSH_SENDER,
  type IPushSender,
  type PushSendResult,
} from '../../src/modules/notifications/domain/push-sender.interface';
import {
  purgeNotificationLog,
  stopScheduledJobs,
} from '../shared/scheduled-jobs';

/** One tick of ADR-030's cron, in minutes. */

/** Friday — the fixture groups' recitation day unless a case needs another. */
const FRIDAY = 5;
/** Monday — the day every fixture instant below falls on, student-local. */

const TUNIS = 'Africa/Tunis'; // UTC+1, no DST

/** Monday 2026-09-07, 20:00 in Tunis. */
/** The same Monday, 20:00 in Auckland — eleven hours earlier in UTC. */
/** Local midnight entering Friday 2026-09-11, in each timezone. */

const STARTED_AT = '2026-06-01';

interface Student {
  userId: string;
  membershipId: string;
  groupId: string;
  deviceTokenId: string;
}

interface LogRow {
  category: string;
  outcome: string;
  transport_reference: string | null;
}

/**
 * F-NOT-05 end to end against real Postgres: every one of SAS §22.2's eight
 * events driven through the ONE `NotificationService` path (ADR-009,
 * SA §21), with the EXT-03 transport replaced by a recorder so the payload
 * that would have crossed the third party can be inspected field by field
 * (BR-46).
 *
 * The transport is the only thing stubbed. Preferences, the DBT-15
 * catalogue with its `is_mutable` flags, DB-CHK-09's trigger, the §22.3
 * suppression reads and every `notification_log` row are the real ones.
 */
describe('F-NOT-05 — notification dispatch (SAS §22, SA §21) Integration', () => {
  jest.setTimeout(120000);

  let app: INestApplication<App>;
  let dataSource: DataSource;
  let membershipListener: MembershipNotificationListener;

  const testEmailDomain = '@test-notification-dispatch.com';
  const testGroupPrefix = 'F-NOT-05 dispatch group';

  /** Everything the recorder saw, in order. */
  const pushed: Array<{ token: string; payload: PushPayload }> = [];
  let nextSendResult: PushSendResult = {
    status: 'sent',
    transportReference: 'expo-ticket',
  };
  let sendThrows = false;

  const recordingSender: IPushSender = {
    send: (token: string, payload: PushPayload): Promise<PushSendResult> => {
      pushed.push({ token, payload });
      if (sendThrows) {
        return Promise.reject(new Error('FCM unreachable'));
      }
      return Promise.resolve(nextSendResult);
    },
  };

  let sharedTeacherId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PUSH_SENDER)
      .useValue(recordingSender)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();

    // ADR-024's crons are live inside a booted AppModule; every suite
    // drives the jobs it cares about with its own clock instead.
    stopScheduledJobs(app);

    dataSource = app.get(DataSource);
    membershipListener = app.get(MembershipNotificationListener);

    await cleanDatabase();
    sharedTeacherId = await createUser('Teacher', TUNIS);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await cleanDatabase();
    }
    await app.close();
  });

  beforeEach(() => {
    pushed.length = 0;
    sendThrows = false;
    nextSendResult = { status: 'sent', transportReference: 'expo-ticket' };
  });

  async function cleanDatabase(): Promise<void> {
    await purgeNotificationLog(dataSource);
    const mine = `(SELECT id FROM users WHERE email LIKE $1)`;
    const params = [`%${testEmailDomain}`];
    for (const statement of [
      `DELETE FROM notification_log WHERE user_id IN ${mine}`,
      `DELETE FROM notification_preferences WHERE user_id IN ${mine}`,
      `DELETE FROM device_tokens WHERE user_id IN ${mine}`,
      `DELETE FROM payment_records WHERE membership_id IN (SELECT id FROM memberships WHERE user_id IN ${mine})`,
      `DELETE FROM daily_reports WHERE membership_id IN (SELECT id FROM memberships WHERE user_id IN ${mine})`,
      `DELETE FROM weekly_reports WHERE membership_id IN (SELECT id FROM memberships WHERE user_id IN ${mine})`,
      `DELETE FROM coverage_intervals WHERE coverage_id IN (SELECT id FROM memorization_coverage WHERE membership_id IN (SELECT id FROM memberships WHERE user_id IN ${mine}))`,
      `DELETE FROM memorization_coverage WHERE membership_id IN (SELECT id FROM memberships WHERE user_id IN ${mine})`,
      `DELETE FROM memberships WHERE user_id IN ${mine}`,
      `DELETE FROM join_requests WHERE user_id IN ${mine}`,
      `DELETE FROM groups WHERE name LIKE '${testGroupPrefix}%' AND $1::text IS NOT NULL`,
      `DELETE FROM audit_entries WHERE actor_id IN ${mine}`,

      `DELETE FROM users WHERE email LIKE $1`,
    ]) {
      await dataSource.query(statement, params);
    }
  }

  async function createUser(role: string, timezone: string): Promise<string> {
    const id = uuidv7();
    await dataSource.query(
      `INSERT INTO users (id, email, firebase_uid, role, full_name, gender, timezone)
       VALUES ($1, $2, ('fixture:' || $2::varchar), $3, $4, 'Male', $5)`,
      [
        id,
        `${role.toLowerCase()}-${id}${testEmailDomain}`,
        role,
        `فلان الفلاني ${id.slice(0, 6)}`,
        timezone,
      ],
    );
    return id;
  }

  async function createGroup(
    options: { recitationDay?: number; archivedAt?: string | null } = {},
  ): Promise<string> {
    const id = uuidv7();
    await dataSource.query(
      `INSERT INTO groups (
         id, name, gender, recitation_day, enrollment_status,
         lifecycle_state, teacher_id,  created_by, archived_at
       ) VALUES ($1, $2, 'Male', $3, 'Closed', $4, $5, $5, $6)`,
      [
        id,
        `${testGroupPrefix} ${uuidv7()}`,
        options.recitationDay ?? FRIDAY,
        options.archivedAt ? 'Archived' : 'Active',
        sharedTeacherId,
        options.archivedAt ?? null,
      ],
    );
    return id;
  }

  async function registerDevice(userId: string): Promise<string> {
    const id = uuidv7();
    await dataSource.query(
      `INSERT INTO device_tokens (id, user_id, token, platform)
       VALUES ($1, $2, $3, 'iOS')`,
      [id, userId, `ExponentPushToken[${id}]`],
    );
    return id;
  }

  /** A Student with a live membership, a live group and a live push token. */
  async function createStudent(
    options: {
      timezone?: string;
      recitationDay?: number;
      archivedAt?: string | null;
      terminated?: boolean;
      startedAt?: string;
      withDevice?: boolean;
      groupId?: string;
    } = {},
  ): Promise<Student> {
    const userId = await createUser('Student', options.timezone ?? TUNIS);
    const groupId =
      options.groupId ??
      (await createGroup({
        recitationDay: options.recitationDay,
        archivedAt: options.archivedAt,
      }));
    const membershipId = uuidv7();
    await dataSource.query(
      `INSERT INTO memberships (id, user_id, group_id, state, started_at, ended_at)
       VALUES ($1, $2, $3, $4, $5::date, $6::date)`,
      [
        membershipId,
        userId,
        groupId,
        options.terminated ? 'Terminated' : 'Active',
        options.startedAt ?? STARTED_AT,
        options.terminated ? '2026-09-01' : null,
      ],
    );
    const deviceTokenId =
      options.withDevice === false ? '' : await registerDevice(userId);
    return { userId, membershipId, groupId, deviceTokenId };
  }

  /**
   * The seeded Supervisor, with a known password, for the cases that drive a real
   * endpoint rather than a listener directly.
   */
  async function loginAsAdmin(): Promise<string> {
    const admins: Array<{ id: string; email: string }> = await dataSource.query(
      "SELECT id, email FROM users WHERE role = 'Supervisor' AND supervisor_scope = 'Both' LIMIT 1",
    );
    const login = await signInFixture(app, admins[0].email);
    return login.body.access_token;
  }

  async function mute(userId: string, category: string): Promise<void> {
    await dataSource.query(
      `INSERT INTO notification_preferences (id, user_id, category, muted)
       VALUES ($1, $2, $3, true)`,
      [uuidv7(), userId, category],
    );
  }

  /**
   * The pushes addressed at one resource. Every evaluator sweep in this
   * suite is GLOBAL — that is what a scheduled job does — so an assertion
   * about "nothing was sent" has to be about THIS fixture, never about the
   * recorder as a whole.
   */
  function pushedFor(resourceId: string): PushPayload[] {
    return pushed
      .map((entry) => entry.payload)
      .filter((payload) => payload.resourceId === resourceId);
  }

  /**
   * A listener's row lands after the response it followed (ADR-032), so a
   * suite that triggers one waits for it rather than sleeping — otherwise
   * the write is still in flight when the suite tears its fixtures down.
   */
  async function eventuallyLogged(userId: string): Promise<LogRow[]> {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const rows = await logFor(userId);
      if (rows.length > 0) {
        return rows;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return logFor(userId);
  }

  async function logFor(userId: string): Promise<LogRow[]> {
    return dataSource.query<LogRow[]>(
      `SELECT category, outcome, transport_reference
         FROM notification_log
        WHERE user_id = $1
        ORDER BY dispatched_at, category`,
      [userId],
    );
  }

  /**
   * ISS #135's column, read back. `logFor` above deliberately does not
   * select it — every assertion written before this issue compares the whole
   * row — so the subject is asserted separately where it is the point.
   */

  /** Just the subjects this user was notified about, in dispatch order. */

  /**
   * A listener's rows land after the response it followed (ADR-032), and a
   * fan-out lands as several. Wait for the count the case expects rather
   * than for the first row, so an assertion cannot pass on a partial write.
   */

  // ────────────────────────────────────────────────────────────────────
  // BR-46 — the payload, on every event type, with no exceptions
  // ────────────────────────────────────────────────────────────────────

  describe('N-08 removed from group → Student (account-critical)', () => {
    it('resolves the removed Student from the membership and dispatches', async () => {
      const student = await createStudent();

      await membershipListener.onMembershipTerminated(
        new MembershipTerminatedEvent(
          student.membershipId,
          sharedTeacherId,
          '2026-09-07',
        ),
      );

      expect(await logFor(student.userId)).toEqual([
        {
          category: 'N-08',
          outcome: 'Sent',
          transport_reference: 'expo-ticket',
        },
      ]);
    });

    it('is not suppressible by mute — DB-CHK-09 refuses the row (BR-61)', async () => {
      const student = await createStudent();

      await expect(mute(student.userId, 'N-08')).rejects.toThrow(
        /account-critical/i,
      );
    });
  });

  // ────────────────────────────────────────────────────────────────────
  // N-01 — the highest-risk piece: per-timezone correctness + all six
  // §22.3 suppression conditions
  // ────────────────────────────────────────────────────────────────────

  describe('EventEmitter2 wiring — the listeners are reachable from a request', () => {
    it('DELETE /memberships/{id} produces the N-08 row through the real event bus', async () => {
      const student = await createStudent();
      const admin = await loginAsAdmin();

      await request(app.getHttpServer())
        .delete(`/api/v1/memberships/${student.membershipId}`)
        .set('Authorization', `Bearer ${admin}`)
        .expect(HttpStatus.OK);

      // ADR-032: the use case does not await its listener, so the row lands
      // after the response. Poll rather than assume an ordering.
      const rows = await eventuallyLogged(student.userId);

      expect(rows).toEqual([
        {
          category: 'N-08',
          outcome: 'Sent',
          transport_reference: 'expo-ticket',
        },
      ]);
      expect(pushedFor(student.membershipId)).toEqual([
        { eventType: 'N-08', resourceId: student.membershipId },
      ]);
    });
  });

  describe('External-service failure never surfaces on the triggering request', () => {
    it('DELETE /memberships/{id} still answers 200 with the transport down', async () => {
      const student = await createStudent();
      const admin = await loginAsAdmin();
      sendThrows = true;

      const response = await request(app.getHttpServer())
        .delete(`/api/v1/memberships/${student.membershipId}`)
        .set('Authorization', `Bearer ${admin}`);

      expect(response.status).toBe(HttpStatus.OK);
      expect(response.body.data).toEqual({
        membership_id: student.membershipId,
        state: 'Terminated',
      });

      // The listener runs fire-and-forget after the response. Wait for the
      // outcome row rather than a fixed delay, so nothing this suite
      // started is still in flight when it finishes — and confirm the
      // transport failure was recorded, not thrown (FR-NOTIF-08), while
      // the removal itself stands (BR-60).
      const logged = await eventuallyLogged(student.userId);
      expect(logged).toEqual([
        { category: 'N-08', outcome: 'Failed', transport_reference: null },
      ]);
      const rows = await dataSource.query<Array<{ state: string }>>(
        `SELECT state FROM memberships WHERE id = $1`,
        [student.membershipId],
      );
      expect(rows[0].state).toBe('Terminated');
    });
  });
});
