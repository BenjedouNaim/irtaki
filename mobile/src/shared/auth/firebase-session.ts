// Web preview is not a supported sign-in platform. Keep native SDK imports
// out of its bundle; real authentication is installed in the native build.
export async function signInWithGoogle(): Promise<string | null> {
  throw new Error('Google Sign-In requires the native Irtaki app');
}
export async function getFirebaseToken(
  _forceRefresh = false,
): Promise<string | null> {
  return null;
}
export async function restoreFirebaseToken(): Promise<string | null> {
  return null;
}
export async function signOutFirebase(): Promise<void> {}
