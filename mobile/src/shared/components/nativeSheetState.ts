import type { ReactNode } from 'react';
import { create } from 'zustand';

export interface ModalSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** A swipe or system back dismisses the entire sheet, even during editing. */
  onDismiss?: () => void;
  children: ReactNode;
  tall?: boolean;
  testID?: string;
}

type NativeSheet = Omit<ModalSheetProps, 'visible'> & { id: symbol };

interface NativeSheetState {
  sheet: NativeSheet | null;
  setSheet: (sheet: NativeSheet | null) => void;
}

// Only the active, in-memory sheet content is passed to the native stack route.
export const useNativeSheetState = create<NativeSheetState>((set) => ({
  sheet: null,
  setSheet: (sheet) => set({ sheet }),
}));
