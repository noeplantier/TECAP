import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import { blur, type Tone, toneBorder, toneGlow, toneSoftBorder, toneWash } from './tones';

/**
 * The shop's card. `highlighted` gives the selected look (full border, tint, halo); `glass` is
 * for surfaces floating over content.
 */
export function Card({
  tone = 'neutral',
  highlighted = false,
  glass = false,
  style,
  children,
  testID,
}: {
  tone?: Tone;
  highlighted?: boolean;
  glass?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { borderColor: toneSoftBorder[tone] },
        glass && [styles.glass, blur(14)],
        highlighted && [
          { borderColor: toneBorder[tone], backgroundColor: toneWash[tone] },
          toneGlow[tone].soft,
        ],
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  glass: { backgroundColor: colors.glass },
});
