export const NOTIFICATION_DISPATCH_CONTEXT_REPOSITORY = Symbol(
  'NOTIFICATION_DISPATCH_CONTEXT_REPOSITORY',
);

/** One live `device_tokens` row as the transport needs it (E-09, DBT-14). */
export interface LiveDeviceToken {
  id: string;
  token: string;
}

export interface INotificationDispatchContextRepository {
  /**
   * §22.3 "no valid device token exists": the recipient's live tokens —
   * `invalidated_at IS NULL` — in one indexed read.
   */
  findLiveDeviceTokens(userId: string): Promise<LiveDeviceToken[]>;

  /** UC-15 E2 / SAS §22.5: mark a provider-rejected token invalidated. */
  invalidateDeviceToken(tokenId: string): Promise<void>;

  /**
   * `notification_preferences.muted` for one (user, category), merged with
   * `notification_categories.is_mutable` — R-15's "absent = unmuted" and
   * BR-61's "account-critical is never mutable" resolved in the query.
   * Null when the category code is not in the DBT-15 catalogue.
   */
  findPreference(
    userId: string,
    category: string,
  ): Promise<{ isMutable: boolean; muted: boolean } | null>;

  /** The `users.id` holding a membership — N-08's recipient (DE-09). */
  findMembershipHolderUserId(membershipId: string): Promise<string | null>;
}
