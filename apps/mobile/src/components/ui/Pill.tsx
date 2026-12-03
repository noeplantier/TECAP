import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing, touch } from '../../theme';
import { toneBorder, toneGlow, toneWash } from './tones';

/** A choice chip, as the shop's tabs: lit only while selected. */
export function Pill({
  label,
  selected,
  onPress,
  tone = 'pink',
  role = 'button',
  testID,
  disabled = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  tone?: 'pink' | 'gold';
  /** `tab` when the pills switch what the page shows. */
  role?: 'button' | 'tab' | 'radio';
  testID?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={disabled ? { selected, disabled } : { selected }}
      disabled={disabled}
      testID={testID}
      style={[
        styles.pill,
        disabled && styles.off,
        selected && [
          { borderColor: toneBorder[tone], backgroundColor: toneWash[tone] },
          toneGlow[tone].active,
        ],
      ]}
    >
      <Text
        style={[styles.text, selected && styles.textOn, selected && tone === 'gold' && styles.gold]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  text: { color: colors.mutedStrong, fontSize: 13, fontWeight: '600' },
  textOn: { color: colors.text, fontWeight: '900' },
  gold: { color: colors.gold },
  off: { opacity: 0.4 },
});
