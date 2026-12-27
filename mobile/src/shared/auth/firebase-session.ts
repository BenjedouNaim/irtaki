// The browser SDK is already supplied and pinned by @react-native-firebase/app.
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';

let webAuth: Auth | undefined;

function getWebAuth(): Auth | undefined {
  const config = process.env.EXPO_PUBLIC_FIREBASE_WEB_CONFIG;
  if (typeof window === 'undefined' || !config) return undefined;
  webAuth ??= getAuth(
    initializeApp(JSON.parse(config) as FirebaseOptions, 'irtaki-web'),
  );
  return webAuth;
}

export async function signInWithGoogle(): Promise<string | null> {
  const auth = getWebAuth();
  if (!auth) throw new Error('Firebase web sign-in is not configured');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const { user } = await signInWithPopup(auth, provider);
    return await user.getIdToken();
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error.code === 'auth/popup-closed-by-user' ||
        error.code === 'auth/cancelled-popup-request')
    ) {
      return null;
    }
    throw error;
  }
}

export async function getFirebaseToken(
  forceRefresh = false,
): Promise<string | null> {
  const auth = getWebAuth();
  const user = auth?.currentUser;
  try {
    return user ? await user.getIdToken(forceRefresh) : null;
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error.code === 'auth/user-disabled' ||
        error.code === 'auth/user-token-expired' ||
        error.code === 'auth/invalid-user-token')
    ) {
      return null;
    }
    throw error;
  }
}

export async function restoreFirebaseToken(): Promise<string | null> {
  const auth = getWebAuth();
  if (!auth) return null;
  await auth.authStateReady();
  return getFirebaseToken();
}

export async function signOutFirebase(): Promise<void> {
  if (webAuth) await signOut(webAuth);
}
