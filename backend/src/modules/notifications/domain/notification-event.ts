// Historical category rows are retained for old preferences and delivery logs.
export const NOTIFICATION_EVENT_TYPES = ['N-08'] as const;
export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number];
