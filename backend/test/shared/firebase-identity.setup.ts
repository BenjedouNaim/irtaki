import { FirebaseIdentity } from '../../src/modules/identity/infrastructure/firebase-identity';
import { verifyFixtureToken } from './firebase-fixtures';

jest
  .spyOn(FirebaseIdentity.prototype, 'verify')
  .mockImplementation((token) =>
    Promise.resolve().then(() => verifyFixtureToken(token)),
  );
