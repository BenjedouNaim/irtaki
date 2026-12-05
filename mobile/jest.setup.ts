/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('react-native-reanimated', () => {
  const reanimated = require('react-native-reanimated/mock');
  return reanimated;
});

// Native Firebase is tested at the adapter boundary; components use a mock
// rather than attempting to load Android/iOS native modules in Node.
jest.mock('./src/shared/auth/firebase-session', () => ({
  signInWithGoogle: jest.fn(),
  getFirebaseToken: jest.fn().mockResolvedValue(null),
  restoreFirebaseToken: jest.fn().mockResolvedValue(null),
  signOutFirebase: jest.fn().mockResolvedValue(undefined),
}));
