import { getAuth, signInWithPopup, signOut } from 'firebase/auth';
jest.mock('firebase/app', () => ({ initializeApp: jest.fn() }));
jest.mock('firebase/auth', () => ({
  getAuth: jest.fn(),
  GoogleAuthProvider: jest.fn().mockImplementation(() => ({
    setCustomParameters: jest.fn(),
  })),
  signInWithPopup: jest.fn(),
  signOut: jest.fn(),
}));

const {
  getFirebaseToken,
  restoreFirebaseToken,
  signInWithGoogle,
  signOutFirebase,
} = jest.requireActual<typeof import('../firebase-session')>(
  '../firebase-session.ts',
);

const config = process.env.EXPO_PUBLIC_FIREBASE_WEB_CONFIG;
const user = { getIdToken: jest.fn().mockResolvedValue('firebase-id-token') };
const auth = {
  currentUser: user,
  authStateReady: jest.fn().mockResolvedValue(undefined),
};

beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_FIREBASE_WEB_CONFIG = JSON.stringify({
    apiKey: 'test-key',
    authDomain: 'test.firebaseapp.com',
    projectId: 'test',
    appId: 'test-app',
  });
  jest
    .mocked(getAuth)
    .mockReturnValue(auth as unknown as ReturnType<typeof getAuth>);
});

afterAll(() => {
  if (config === undefined) delete process.env.EXPO_PUBLIC_FIREBASE_WEB_CONFIG;
  else process.env.EXPO_PUBLIC_FIREBASE_WEB_CONFIG = config;
});

it('returns the Firebase ID token from the Google popup', async () => {
  jest.mocked(signInWithPopup).mockResolvedValue({
    user,
  } as unknown as Awaited<ReturnType<typeof signInWithPopup>>);

  await expect(signInWithGoogle()).resolves.toBe('firebase-id-token');
  expect(signInWithPopup).toHaveBeenCalledWith(auth, expect.any(Object));
});

it('treats closing the popup as cancellation', async () => {
  jest
    .mocked(signInWithPopup)
    .mockRejectedValue(
      Object.assign(new Error(), { code: 'auth/popup-closed-by-user' }),
    );

  await expect(signInWithGoogle()).resolves.toBeNull();
});

it('restores, refreshes and signs out the browser session', async () => {
  await expect(restoreFirebaseToken()).resolves.toBe('firebase-id-token');
  expect(auth.authStateReady).toHaveBeenCalled();

  await expect(getFirebaseToken(true)).resolves.toBe('firebase-id-token');
  expect(user.getIdToken).toHaveBeenLastCalledWith(true);

  await signOutFirebase();
  expect(signOut).toHaveBeenCalledWith(auth);
});
