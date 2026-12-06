import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

/** Check at startup and on return to the foreground. Reload only after the
 * SDK verifies and caches an update or an authenticated rollback directive. */
export function useImmediateOtaUpdate(allowed: boolean): void {
  useEffect(() => {
    if (!allowed || !Updates.isEnabled) return;

    let active = true;
    let checking = false;
    let reloading = false;
    let pendingReload = false;

    async function check() {
      if (!active || checking || reloading) return;
      checking = true;
      try {
        if (!pendingReload) {
          const update = await Updates.checkForUpdateAsync();
          if (!active || (!update.isAvailable && !update.isRollBackToEmbedded))
            return;
          const result = await Updates.fetchUpdateAsync();
          pendingReload = result.isNew || result.isRollBackToEmbedded;
        }
        // Never restart JS in the background. If the user left during download,
        // apply the cached update as soon as the app next becomes active.
        if (!active || !pendingReload || AppState.currentState !== 'active')
          return;
        reloading = true;
        await Updates.reloadAsync();
      } catch {
        // Server outages and failed downloads never block use of the app.
        // A failed reload remains pending for another foreground transition.
        reloading = false;
      } finally {
        checking = false;
      }
    }

    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [allowed]);
}
