import type { ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, gradients, radius, spacing } from '../../theme';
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
      {highlighted ? (
        <LinearGradient
          pointerEvents='none'
          colors={tone === 'gold' ? gradients.goldFoil : gradients.hudLine}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.edge}
        />
      ) : null}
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
  /** A strip of light along the top of a highlighted card. */
  edge: { position: 'absolute', top: 0, left: radius.lg, right: radius.lg, height: 2 },
});
