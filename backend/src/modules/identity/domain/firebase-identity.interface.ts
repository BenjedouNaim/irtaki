export const FIREBASE_IDENTITY = Symbol('FIREBASE_IDENTITY');

export interface VerifiedIdentity {
  uid: string;
  email: string;
}

export interface IFirebaseIdentity {
  verify(idToken: string): Promise<VerifiedIdentity>;
}
