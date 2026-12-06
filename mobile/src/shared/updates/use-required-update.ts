import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { checkRequiredUpdate } from './update-policy';

type UpdateStatus = 'checking' | 'allowed' | 'required';

/** Gate all routes before mounting them, then re-evaluate when Android resumes. */
export function useRequiredUpdate(): UpdateStatus {
  const [status, setStatus] = useState<UpdateStatus>(
    Platform.OS === 'android' ? 'checking' : 'allowed',
  );

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let mounted = true;
    let checking = false;
    async function check() {
      if (checking) return;
      checking = true;
      try {
        const required = await checkRequiredUpdate();
        if (mounted) setStatus(required ? 'required' : 'allowed');
      } catch {
        // If Firebase cannot initialize, fail open only when no policy has
        // already been established in this session.
        if (mounted)
          setStatus((previous) =>
            previous === 'checking' ? 'allowed' : previous,
          );
      } finally {
        checking = false;
      }
    }
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return status;
}
