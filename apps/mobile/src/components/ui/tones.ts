import { Platform } from 'react-native';
import { colors, glow } from '../../theme';

/** Pink is the action, gold the premium highlight; neutral for everything else. */
export type Tone = 'neutral' | 'pink' | 'gold';

export const toneBorder: Record<Tone, string> = {
  neutral: colors.line,
  pink: colors.pink,
  gold: colors.gold,
};
export const toneSoftBorder: Record<Tone, string> = {
  neutral: colors.line,
  pink: colors.pinkSoft,
  gold: colors.goldSoft,
};
export const toneWash: Record<Tone, string> = {
  neutral: colors.surfaceStrong,
  pink: colors.pinkWash,
  gold: colors.goldWash,
};
export const toneGlow = {
  neutral: { soft: null, active: null },
  pink: { soft: glow.pink, active: glow.pinkActive },
  gold: { soft: glow.gold, active: glow.goldActive },
} as const;

/** `backdropFilter` only exists on the web; elsewhere the opaque-enough fill alone is used. */
export const blur = (px: number) =>
  (Platform.OS === 'web'
    ? { backdropFilter: `blur(${px}px)`, WebkitBackdropFilter: `blur(${px}px)` }
    : {}) as object;
