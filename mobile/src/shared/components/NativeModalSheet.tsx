import { useEffect, useLayoutEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import { ModalSheetProps, useNativeSheetState } from './nativeSheetState';

/** Presents content through the existing Android native-stack form sheet. */
export function NativeModalSheet({ visible, ...props }: ModalSheetProps) {
  const router = useRouter();
  const id = useRef(Symbol('sheet')).current;
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    if (!visible) return;
    useNativeSheetState.getState().setSheet({ ...latest.current, id });
    router.push(
      latest.current.tall ? '/(app)/native-sheet-tall' : '/(app)/native-sheet',
    );
    return () => {
      const state = useNativeSheetState.getState();
      if (state.sheet?.id === id) {
        // Source-controlled dismissal must not run the native close callback again.
        state.setSheet(null);
        router.back();
      }
    };
  }, [visible, id, router]);

  useLayoutEffect(() => {
    const state = useNativeSheetState.getState();
    if (visible && state.sheet?.id === id) {
      const changedHeight =
        Boolean(state.sheet.tall) !== Boolean(latest.current.tall);
      state.setSheet({ ...latest.current, id });
      // Android's native detent is set at presentation time. Replace the
      // sheet (not the underlying onboarding screen) when the editor opens.
      if (changedHeight) {
        router.replace(
          latest.current.tall
            ? '/(app)/native-sheet-tall'
            : '/(app)/native-sheet',
        );
      }
    }
  });

  return null;
}
