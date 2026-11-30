import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../theme';

/**
 * A choice among a few options, saved as soon as one is picked. The new choice shows at once and
 * goes back to the saved one, with a message, if the save did not go through.
 */
export function ChoiceField({
  label,
  choices,
  value,
  disabled = false,
  onSelect,
}: {
  label: string;
  choices: ReadonlyArray<{ value: string; label: string }>;
  value: string;
  disabled?: boolean;
  /** Must resolve only once the change is really saved, and reject otherwise. */
  onSelect: (value: string) => Promise<void>;
}) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = pending ?? value;

  const choose = async (next: string) => {
    if (pending || next === value) return;
    setPending(next);
    setError(null);
    try {
      await onSelect(next);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Enregistrement impossible.');
    } finally {
      setPending(null);
    }
  };

  return (
    <View style={styles.box}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chips} accessibilityRole='radiogroup' accessibilityLabel={label}>
        {choices.map((choice) => (
          <Pressable
            key={choice.value}
            onPress={() => void choose(choice.value)}
            disabled={disabled || pending !== null}
            accessibilityRole='radio'
            accessibilityState={{ selected: shown === choice.value, disabled }}
            style={[styles.chip, shown === choice.value && styles.chipOn]}
          >
            <Text style={[styles.chipText, shown === choice.value && styles.chipTextOn]}>
              {choice.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    paddingVertical: 10,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  label: { color: colors.mutedStrong, fontSize: 13, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.pinkWash, borderColor: colors.pink },
  chipText: { color: colors.mutedStrong, fontSize: 15 },
  chipTextOn: { color: colors.text, fontWeight: '800' },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18 },
});
