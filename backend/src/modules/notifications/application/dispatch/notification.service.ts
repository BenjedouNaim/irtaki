import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  NOTIFICATION_DISPATCH_CONTEXT_REPOSITORY,
  type INotificationDispatchContextRepository,
  type LiveDeviceToken,
} from '../../domain/notification-dispatch-context.repository.interface';
import type { NotificationEventType } from '../../domain/notification-event';
import {
  NOTIFICATION_LOG_REPOSITORY,
  type INotificationLogRepository,
} from '../../domain/notification-log.repository.interface';
import type { NotificationOutcome } from '../../domain/notification-log.entity';
import { buildPushPayload } from '../../domain/push-payload';
import {
  PUSH_SENDER,
  type IPushSender,
  type PushSendResult,
} from '../../domain/push-sender.interface';

type SuppressionReason = 'CATEGORY_MUTED' | 'NO_DEVICE_TOKEN';
export interface NotificationEvent {
  type: NotificationEventType;
  resourceId: string;
}
export interface NotificationRecipient {
  userId: string;
}

export interface DispatchResult {
  outcome: NotificationOutcome;
  /** Set when `outcome` is `Suppressed`; the §22.3 condition that held. */
  reason: SuppressionReason | null;
  transportReference: string | null;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @Inject(NOTIFICATION_DISPATCH_CONTEXT_REPOSITORY)
    private readonly context: INotificationDispatchContextRepository,
    @Inject(NOTIFICATION_LOG_REPOSITORY)
    private readonly log: INotificationLogRepository,
    @Inject(PUSH_SENDER)
    private readonly sender: IPushSender,
  ) {}

  async dispatch(
    event: NotificationEvent,
    recipient: NotificationRecipient,
    category: NotificationEventType,
    now: Date = new Date(),
  ): Promise<DispatchResult> {
    try {
      return await this.run(event, recipient, category, now);
    } catch (err: unknown) {
      // BR-60 / ADR-032: best-effort. Nothing about a dispatch may escape.
      this.logger.error(
        `Notification ${category} to user ${recipient.userId} aborted: ${
          err instanceof Error ? err.message : String(err)
        }`,
        err instanceof Error ? err.stack : undefined,
      );
      // FR-NOTIF-08 still wants the outcome on record. The log write is
      // itself best-effort — it may be the thing that just failed.
      try {
        await this.record(
          recipient.userId,
          category,
          event.resourceId,
          'Failed',
          null,
          now,
        );
      } catch {
        // Nothing left to do: the diagnosis is the ERROR line above.
      }
      return { outcome: 'Failed', reason: null, transportReference: null };
    }
  }

  private async run(
    event: NotificationEvent,
    recipient: NotificationRecipient,
    category: NotificationEventType,
    now: Date,
  ): Promise<DispatchResult> {
    // 1. Preferences — skipped entirely when the category is not mutable.
    const preference = await this.context.findPreference(
      recipient.userId,
      category,
    );
    if (preference === null) {
      this.logger.error(
        `Notification ${category} to user ${recipient.userId} aborted: no notification_categories row for that code`,
      );
      return { outcome: 'Failed', reason: null, transportReference: null };
    }
    if (preference.isMutable && preference.muted) {
      return this.suppress(
        recipient.userId,
        category,
        event.resourceId,
        'CATEGORY_MUTED',
        now,
      );
    }

    const tokens = await this.context.findLiveDeviceTokens(recipient.userId);
    if (tokens.length === 0) {
      return this.suppress(
        recipient.userId,
        category,
        event.resourceId,
        'NO_DEVICE_TOKEN',
        now,
      );
    }

    // 3. Build the payload — BR-46's two fields, and nothing else.
    const payload = buildPushPayload({
      eventType: event.type,
      resourceId: event.resourceId,
    });

    // 4. Send to every live token of the recipient; one push per device.
    let transportReference: string | null = null;
    let anySent = false;
    for (const device of tokens) {
      const result = await this.sendToDevice(device, payload);
      if (result.status === 'sent') {
        anySent = true;
        transportReference ??= result.transportReference;
      }
    }

    // 5. Log the outcome (FR-NOTIF-08). Sent means accepted by FCM,
    // not confirmed display/delivery on a device.
    const outcome: NotificationOutcome = anySent ? 'Sent' : 'Failed';
    await this.record(
      recipient.userId,
      category,
      event.resourceId,
      outcome,
      transportReference,
      now,
    );
    this.logger.log(
      `Notification ${category} to user ${recipient.userId} for resource ${event.resourceId}: ${outcome}`,
    );
    return { outcome, reason: null, transportReference };
  }

  /**
   * SAS §22.5: "at most one retry on transient transport failure; never on
   * invalid-token errors". A rejected token is invalidated (E-09) and not
   * retried — the row is dead, a second attempt cannot change that.
   */
  private async sendToDevice(
    device: LiveDeviceToken,
    payload: ReturnType<typeof buildPushPayload>,
  ): Promise<PushSendResult> {
    let result = await this.sender.send(device.token, payload);

    if (result.status === 'transient-failure') {
      this.logger.warn(
        `Push transport failed transiently for device ${device.id}, retrying once: ${
          result.detail ?? 'no detail'
        }`,
      );
      result = await this.sender.send(device.token, payload);
    }

    if (result.status === 'invalid-token') {
      this.logger.warn(
        `Push token for device ${device.id} rejected as invalid, marking invalidated_at (E-09)`,
      );
      await this.context.invalidateDeviceToken(device.id);
    }

    if (result.status === 'permanent-failure') {
      this.logger.warn(
        `Push configuration or message rejected for device ${device.id}: ${result.detail ?? 'unknown error'}`,
      );
    }

    return result;
  }

  private async suppress(
    userId: string,
    category: NotificationEventType,
    subjectId: string,
    reason: SuppressionReason,
    now: Date,
  ): Promise<DispatchResult> {
    await this.record(userId, category, subjectId, 'Suppressed', null, now);
    this.logger.log(
      `Notification ${category} to user ${userId}: Suppressed (${reason})`,
    );
    return { outcome: 'Suppressed', reason, transportReference: null };
  }

  private async record(
    userId: string,
    category: NotificationEventType,
    subjectId: string,
    outcome: NotificationOutcome,
    transportReference: string | null,
    now: Date,
  ): Promise<void> {
    await this.log.record({
      userId,
      category,
      subjectId,
      outcome,
      transportReference,
      dispatchedAt: now,
    });
  }
}
