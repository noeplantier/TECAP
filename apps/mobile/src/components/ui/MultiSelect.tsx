import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../theme';
import { type DropdownOption, FieldTrigger } from './Dropdown';
import { OptionSheet } from './OptionSheet';

/**
 * A multiple-choice dropdown. Choices are held in the list until "Terminé" confirms them, so
 * nothing is applied by a stray tap. `max` caps how many can be ticked.
 */
export function MultiSelect({
  label,
  values,
  options,
  onChange,
  placeholder = 'Choisir',
  max,
  disabled,
  helper,
  error,
  testID,
}: {
  label: string;
  values: ReadonlyArray<string>;
  options: ReadonlyArray<DropdownOption>;
  onChange: (values: string[]) => void;
  placeholder?: string;
  max?: number;
  disabled?: boolean;
  helper?: string;
  error?: string | null;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);

  const labels = values.map((value) => options.find((o) => o.value === value)?.label ?? value);
  const valueText =
    labels.length <= 2
      ? labels.join(', ')
      : `${labels.slice(0, 2).join(', ')} +${labels.length - 2}`;
  const full = max !== undefined && draft.length >= max;

  const toggle = (value: string) =>
    setDraft((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : full
          ? current
          : [...current, value],
    );
  const confirm = () => {
    onChange(draft);
    setOpen(false);
  };

  return (
    <View style={styles.box}>
      <FieldTrigger
        label={label}
        valueText={valueText}
        placeholder={placeholder}
        disabled={disabled}
        open={open}
        error={error}
        onPress={() => {
          setDraft([...values]);
          setOpen(true);
        }}
        testID={testID}
        accessibilityValue={labels.join(', ') || placeholder}
      />
      {error ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {error}
        </Text>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
      <OptionSheet
        visible={open}
        title={max ? `${label} · ${draft.length}/${max}` : label}
        onClose={() => setOpen(false)}
        testID={testID ? `${testID}-sheet` : undefined}
        footer={
          <Pressable
            onPress={confirm}
            accessibilityRole='button'
            testID={testID ? `${testID}-done` : undefined}
            style={styles.done}
          >
            <Text style={styles.doneText}>Terminé</Text>
          </Pressable>
        }
      >
        {options.map((option) => {
          const on = draft.includes(option.value);
          const blocked = !on && full;
          return (
            <Pressable
              key={option.value}
              onPress={() => toggle(option.value)}
              disabled={blocked}
              accessibilityRole='checkbox'
              accessibilityState={{ checked: on, disabled: blocked }}
              testID={testID ? `${testID}-option-${option.value}` : undefined}
              style={[styles.option, on && styles.optionOn, blocked && styles.optionBlocked]}
            >
              <View style={[styles.box2, on && styles.box2On]}>
                {on ? <Text style={styles.tick}>✓</Text> : null}
              </View>
              <Text style={[styles.optionLabel, on && styles.optionLabelOn]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </OptionSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  helper: { color: colors.muted, fontSize: 12, lineHeight: 17, paddingHorizontal: 4 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  option: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    borderRadius: radius.md,
  },
  optionOn: { backgroundColor: colors.pinkWash },
  optionBlocked: { opacity: 0.4 },
  box2: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  box2On: { backgroundColor: colors.pinkAction, borderColor: colors.pink },
  tick: { color: colors.text, fontSize: 14, fontWeight: '900' },
  optionLabel: { color: colors.mutedStrong, fontSize: 16, flex: 1 },
  optionLabelOn: { color: colors.text, fontWeight: '800' },
  done: {
    minHeight: 50,
    borderRadius: radius.pill,
    backgroundColor: colors.pinkAction,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: { color: colors.text, fontWeight: '900', fontSize: 16 },
});
