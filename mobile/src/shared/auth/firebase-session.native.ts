import {
  getAuth,
  getIdToken,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signOut,
} from '@react-native-firebase/auth';
import {
  GoogleSignin,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';

export async function signInWithGoogle(): Promise<string | null> {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) throw new Error('Google Sign-In is not configured');
  GoogleSignin.configure({ webClientId });
  if (process.env.EXPO_OS === 'android')
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await GoogleSignin.signIn();
  if (!isSuccessResponse(result)) return null;
  if (!result.data.idToken)
    throw new Error('Google Sign-In returned no credential');
  const { user } = await signInWithCredential(
    getAuth(),
    GoogleAuthProvider.credential(result.data.idToken),
  );
  return getIdToken(user);
}

export async function getFirebaseToken(
  forceRefresh = false,
): Promise<string | null> {
  const user = getAuth().currentUser;
  if (!user) return null;
  try {
    return await getIdToken(user, forceRefresh);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error ? error.code : null;
    if (
      code === 'auth/user-disabled' ||
      code === 'auth/user-token-expired' ||
      code === 'auth/invalid-user-token'
    )
      return null;
    throw error;
  }
}

export async function restoreFirebaseToken(): Promise<string | null> {
  const user = await new Promise<ReturnType<typeof getAuth>['currentUser']>(
    (resolve) => {
      const unsubscribe = onAuthStateChanged(getAuth(), (current) => {
        unsubscribe();
        resolve(current);
      });
    },
  );
  return user ? getIdToken(user) : null;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(getAuth());
  try {
    await GoogleSignin.signOut();
  } catch {
    /* Firebase session is already ended. */
  }
}
