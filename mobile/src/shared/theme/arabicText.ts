import { I18nManager } from 'react-native';

/** RN swaps left/right under forced RTL; this stays on the physical reading side. */
export const arabicText = {
  writingDirection: 'rtl',
  textAlign: I18nManager.isRTL ? 'left' : 'right',
} as const;
