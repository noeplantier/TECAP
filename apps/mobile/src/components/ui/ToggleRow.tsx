import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';

/** A genuine on/off preference: label and hint on the left, switch on the right. */
export function ToggleRow({
  label,
  hint,
  value,
  disabled,
  onChange,
  testID,
}: {
  label: string;
  hint?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole='switch'
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => onChange(!value)}
      testID={testID}
      style={styles.row}
    >
      <View style={styles.copy}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <View style={[styles.track, value && styles.trackOn, disabled && styles.off]}>
        <View style={[styles.knob, value && styles.knobOn]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 6 },
  copy: { flex: 1 },
  label: { color: colors.text, fontSize: 16, fontWeight: '700' },
  hint: { color: colors.mutedStrong, fontSize: 13, lineHeight: 18, marginTop: 2 },
  track: {
    width: 52,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceSoft,
    padding: 3,
    justifyContent: 'center',
  },
  trackOn: { backgroundColor: colors.pink },
  off: { opacity: 0.5 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.text },
  knobOn: { alignSelf: 'flex-end' },
});
