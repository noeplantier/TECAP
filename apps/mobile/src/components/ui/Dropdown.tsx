import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius } from '../../theme';
import { OptionSheet } from './OptionSheet';

export type DropdownOption = { value: string; label: string; description?: string };

/** The closed field every dropdown shares: label above, current value, chevron. */
export function FieldTrigger({
  label,
  valueText,
  placeholder,
  disabled,
  open,
  error,
  onPress,
  testID,
  accessibilityValue,
}: {
  label: string;
  valueText: string;
  placeholder: string;
  disabled?: boolean;
  open: boolean;
  error?: string | null;
  onPress: () => void;
  testID?: string;
  accessibilityValue?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole='combobox'
      accessibilityLabel={`${label} : ${accessibilityValue ?? (valueText || placeholder)}`}
      accessibilityState={{ expanded: open, disabled: Boolean(disabled) }}
      testID={testID}
      style={({ pressed }) => [
        styles.trigger,
        open && styles.triggerOpen,
        error ? styles.triggerError : null,
        disabled && styles.triggerDisabled,
        pressed && styles.triggerPressed,
      ]}
    >
      <View style={styles.triggerCopy}>
        <Text style={styles.triggerLabel} numberOfLines={1}>
          {label}
        </Text>
        <Text
          style={[styles.triggerValue, !valueText && styles.triggerPlaceholder]}
          numberOfLines={1}
        >
          {valueText || placeholder}
        </Text>
      </View>
      <Text style={[styles.chevron, open && styles.chevronOpen]}>⌄</Text>
    </Pressable>
  );
}

/**
 * A single-choice dropdown. The choice is applied the moment an option is tapped and the list
 * closes. `custom` adds a free-text entry for values that are not in the list.
 */
export function Dropdown({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choisir',
  disabled,
  helper,
  error,
  custom,
  testID,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<DropdownOption>;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  helper?: string;
  error?: string | null;
  custom?: { label: string; placeholder: string; maxLength?: number };
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const selected = options.find((option) => option.value === value);
  const valueText = value === '' ? '' : (selected?.label ?? value);

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  const useDraft = () => {
    const clean = draft.trim();
    if (!clean) return;
    setDraft('');
    choose(clean);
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
        onPress={() => setOpen(true)}
        testID={testID}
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
        title={label}
        onClose={() => setOpen(false)}
        testID={testID ? `${testID}-sheet` : undefined}
        footer={
          custom ? (
            <View style={styles.customRow}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={custom.placeholder}
                placeholderTextColor={colors.muted}
                maxLength={custom.maxLength ?? 120}
                accessibilityLabel={custom.label}
                returnKeyType='done'
                onSubmitEditing={useDraft}
                style={styles.customInput}
                testID={testID ? `${testID}-custom` : undefined}
              />
              <Pressable
                onPress={useDraft}
                disabled={!draft.trim()}
                accessibilityRole='button'
                accessibilityLabel='Utiliser cette valeur'
                style={[styles.customButton, !draft.trim() && styles.customButtonOff]}
              >
                <Text style={styles.customButtonText}>OK</Text>
              </Pressable>
            </View>
          ) : undefined
        }
      >
        {options.map((option) => {
          const on = option.value === value;
          return (
            <Pressable
              key={option.value || '__empty'}
              onPress={() => choose(option.value)}
              accessibilityRole='radio'
              accessibilityState={{ selected: on }}
              testID={testID ? `${testID}-option-${option.value || 'none'}` : undefined}
              style={({ pressed }) => [
                styles.option,
                on && styles.optionOn,
                pressed && styles.optionPressed,
              ]}
            >
              <View style={styles.optionCopy}>
                <Text style={[styles.optionLabel, on && styles.optionLabelOn]}>{option.label}</Text>
                {option.description ? (
                  <Text style={styles.optionDescription}>{option.description}</Text>
                ) : null}
              </View>
              {on ? <Text style={styles.check}>✓</Text> : null}
            </Pressable>
          );
        })}
      </OptionSheet>
    </View>
  );
}

export const dropdownStyles = {
  trigger: {
    minHeight: 58,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
};

const styles = StyleSheet.create({
  box: { gap: 6 },
  trigger: dropdownStyles.trigger,
  triggerOpen: { borderColor: colors.pink },
  triggerError: { borderColor: colors.danger },
  triggerDisabled: { opacity: 0.5 },
  triggerPressed: { backgroundColor: colors.surfaceStrong },
  triggerCopy: { flex: 1, gap: 2 },
  triggerLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  triggerValue: { color: colors.text, fontSize: 16, fontWeight: '600' },
  triggerPlaceholder: { color: colors.muted, fontWeight: '400' },
  chevron: { color: colors.mutedStrong, fontSize: 22, marginLeft: 8, marginTop: -6 },
  chevronOpen: { color: colors.pink, transform: [{ rotate: '180deg' }], marginTop: 6 },
  helper: { color: colors.muted, fontSize: 12, lineHeight: 17, paddingHorizontal: 4 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  option: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: radius.md,
  },
  optionOn: { backgroundColor: colors.pinkWash },
  optionPressed: { backgroundColor: colors.surfaceStrong },
  optionCopy: { flex: 1, gap: 2 },
  optionLabel: { color: colors.mutedStrong, fontSize: 16 },
  optionLabelOn: { color: colors.text, fontWeight: '800' },
  optionDescription: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  check: { color: colors.pink, fontSize: 18, fontWeight: '900', marginLeft: 10 },
  customRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  customInput: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: 16,
    backgroundColor: colors.canvas,
  },
  customButton: {
    minHeight: 48,
    minWidth: 56,
    borderRadius: radius.md,
    backgroundColor: colors.pinkAction,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customButtonOff: { opacity: 0.4 },
  customButtonText: { color: colors.text, fontWeight: '900', fontSize: 15 },
});
