import type { ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { colors, glow, gradients, radius, spacing, touch, typography } from '../../theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  /** While true the button cannot be pressed again and says so. */
  busy?: boolean;
  busyLabel?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** The one filled button of a screen or card: pink to act, gold for premium. */
export function PrimaryButton({
  tone = 'pink',
  label,
  onPress,
  icon,
  disabled = false,
  busy = false,
  busyLabel = 'Un instant…',
  accessibilityLabel,
  style,
  testID,
}: ButtonProps & { tone?: 'pink' | 'gold' }) {
  const off = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole='button'
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy }}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        styles.primary,
        tone === 'gold' ? styles.gold : styles.pink,
        off && styles.off,
        pressed && styles.pressed,
        style,
      ]}
    >
      {/* Metallic fill over the flat colour; a disabled button stays flat. */}
      {!off ? (
        <LinearGradient
          pointerEvents='none'
          colors={tone === 'gold' ? gradients.goldFoil : gradients.pinkNeon}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.fill}
        />
      ) : null}
      {icon}
      <Text
        style={[
          styles.label,
          tone === 'gold' ? styles.onGold : styles.onPink,
          off && styles.offText,
        ]}
        numberOfLines={1}
      >
        {busy ? busyLabel : label}
      </Text>
    </Pressable>
  );
}

/** Outlined button for the other choices. */
export function SecondaryButton({
  tone = 'neutral',
  label,
  onPress,
  icon,
  disabled = false,
  busy = false,
  busyLabel = 'Un instant…',
  accessibilityLabel,
  style,
  testID,
}: ButtonProps & { tone?: 'neutral' | 'pink' | 'gold' | 'danger' }) {
  const off = disabled || busy;
  const color = {
    neutral: colors.text,
    pink: colors.pinkLight,
    gold: colors.gold,
    danger: colors.danger,
  }[tone];
  const border = tone === 'neutral' ? colors.lineBright : color;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole='button'
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy }}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        styles.secondary,
        { borderColor: border },
        off && styles.dimmed,
        pressed && styles.pressed,
        style,
      ]}
    >
      {icon}
      <Text style={[styles.label, styles.secondaryLabel, { color }]} numberOfLines={1}>
        {busy ? busyLabel : label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
  },
  primary: { minHeight: touch.button },
  fill: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: radius.pill,
    borderTopWidth: 1,
    borderTopColor: colors.gleam,
  },
  pink: { backgroundColor: colors.pinkAction, ...glow.pink },
  gold: { backgroundColor: colors.gold, ...glow.gold },
  off: { backgroundColor: colors.surfaceSoft, shadowOpacity: 0, elevation: 0 },
  secondary: { minHeight: touch.min, borderWidth: 1 },
  dimmed: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.98 }], opacity: 0.88 },
  label: { ...typography.button, flexShrink: 1 },
  secondaryLabel: { fontSize: 15, fontWeight: '800' },
  onPink: { color: colors.onAccent },
  onGold: { color: colors.onGold },
  offText: { color: colors.mutedStrong },
});
