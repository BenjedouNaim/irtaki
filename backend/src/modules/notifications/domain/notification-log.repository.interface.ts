import type { NotificationLogEntry } from './notification-log.entity';

export const NOTIFICATION_LOG_REPOSITORY = Symbol(
  'NOTIFICATION_LOG_REPOSITORY',
);

export interface INotificationLogRepository {
  /** FR-NOTIF-08: one write-once row per dispatch decision (DBT-17). */
  record(entry: NotificationLogEntry): Promise<void>;
}
