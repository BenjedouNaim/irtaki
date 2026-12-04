import { nativeApplicationVersion } from 'expo-application';
import {
  ensureInitialized,
  fetchAndActivate,
  getRemoteConfig,
  getString,
  setConfigSettings,
} from '@react-native-firebase/remote-config';
import { requiresUpdate } from './version-policy';

const MINIMUM_VERSION_KEY = 'min_android_version';
const FETCH_TIMEOUT_MS = 5_000;
const FETCH_INTERVAL_MS = 5 * 60_000;
const CHECK_TIMEOUT_MS = 7_000;

/** Remote Config persists activated values across app restarts. No user data is
 * sent by this application to Remote Config; its SDK manages installation metadata. */
export async function checkRequiredUpdate(): Promise<boolean> {
  let cached: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const check = async () => {
      const config = getRemoteConfig();
      await ensureInitialized(config);
      cached = getString(config, MINIMUM_VERSION_KEY);
      await setConfigSettings(config, {
        fetchTimeMillis: FETCH_TIMEOUT_MS,
        minimumFetchIntervalMillis: FETCH_INTERVAL_MS,
      });
      await fetchAndActivate(config);
      return requiresUpdate(
        nativeApplicationVersion,
        getString(config, MINIMUM_VERSION_KEY),
      );
    };
    // Bound the entire check, including SDK initialization and installation
    // token requests, not just the native Remote Config HTTP request.
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Update check timed out')),
        CHECK_TIMEOUT_MS,
      );
    });
    return await Promise.race([check(), timeout]);
  } catch (error) {
    // If initialization never finished, the caller keeps its previous decision
    // (or allows access on first launch). Otherwise use the activated cache.
    if (cached === undefined) throw error;
    return requiresUpdate(nativeApplicationVersion, cached);
  } finally {
    clearTimeout(timer);
  }
}
