export const GROUP_PAYMENT_SCOPE = Symbol('GROUP_PAYMENT_SCOPE');
export interface IGroupPaymentScope {
  groupExists(groupId: string): Promise<boolean>;
}
