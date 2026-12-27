import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type {
  INotificationDispatchContextRepository,
  LiveDeviceToken,
} from '../domain/notification-dispatch-context.repository.interface';

interface RawTokenRow {
  id: string;
  token: string;
}

interface RawPreferenceRow {
  is_mutable: boolean;
  muted: boolean;
}

@Injectable()
export class NotificationDispatchContextRepository implements INotificationDispatchContextRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** §22.3 "no valid device token exists" — `invalidated_at IS NULL` (E-09). */
  async findLiveDeviceTokens(userId: string): Promise<LiveDeviceToken[]> {
    const rows = await this.dataSource.query<RawTokenRow[]>(
      `SELECT id, token
         FROM device_tokens
        WHERE user_id = $1
          AND invalidated_at IS NULL
        ORDER BY last_seen_at DESC`,
      [userId],
    );
    return rows.map((row) => ({ id: row.id, token: row.token }));
  }

  /**
   * UC-15 E2 / SAS §22.5: a transport-reported invalid token is marked
   * `invalidated_at`, never physically deleted here — DBD §25's permitted
   * physical delete belongs to API-049, and E-09 keeps invalidation as a
   * distinct logical state.
   */
  async invalidateDeviceToken(tokenId: string): Promise<void> {
    await this.dataSource.query(
      `UPDATE device_tokens
          SET invalidated_at = now()
        WHERE id = $1
          AND invalidated_at IS NULL`,
      [tokenId],
    );
  }

  /**
   * The DBT-15 catalogue row LEFT JOINed onto this user's DBT-16 preference
   * through DB-IDX-09 — `is_mutable` (BR-61's authority) and `muted` with
   * R-15's "absent = unmuted" resolved in the query, exactly as API-050's
   * own read does.
   */
  async findPreference(
    userId: string,
    category: string,
  ): Promise<{ isMutable: boolean; muted: boolean } | null> {
    const rows = await this.dataSource.query<RawPreferenceRow[]>(
      `SELECT c.is_mutable,
              COALESCE(p.muted, false) AS muted
         FROM notification_categories c
         LEFT JOIN notification_preferences p
                ON p.category = c.code
               AND p.user_id = $1
        WHERE c.code = $2
        LIMIT 1`,
      [userId, category],
    );
    if (rows.length === 0) {
      return null;
    }
    return { isMutable: rows[0].is_mutable, muted: rows[0].muted };
  }

  /** DE-09's recipient: the Student whose membership was terminated. */
  async findMembershipHolderUserId(
    membershipId: string,
  ): Promise<string | null> {
    const rows = await this.dataSource.query<Array<{ user_id: string }>>(
      `SELECT user_id FROM memberships WHERE id = $1 LIMIT 1`,
      [membershipId],
    );
    return rows.length === 0 ? null : rows[0].user_id;
  }
}
