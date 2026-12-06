import { forwardRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radius, spacing, touch, typography } from '../../theme';

type FieldProps = Pick<
  TextInputProps,
  | 'value'
  | 'onChangeText'
  | 'keyboardType'
  | 'autoCapitalize'
  | 'autoComplete'
  | 'textContentType'
  | 'returnKeyType'
  | 'onSubmitEditing'
  | 'maxLength'
  | 'placeholder'
> & {
  label: string;
  /** Shown under the field when something is wrong, and read out with it. */
  error?: string;
  hint?: string;
  optional?: boolean;
  testID?: string;
};

/** A labelled field: the label stays visible, the error says what to do. */
export const TextField = forwardRef<TextInput, FieldProps>(function TextField(
  { label, error, hint, optional, testID, ...input },
  ref,
) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {optional ? <Text style={styles.optional}> · facultatif</Text> : null}
      </Text>
      <TextInput
        ref={ref}
        {...input}
        testID={testID}
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, error ? styles.inputError : null]}
        autoCorrect={false}
      />
      {error ? (
        <Text style={styles.error} accessibilityRole='alert' accessibilityLiveRegion='polite'>
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
});

/** One consent: a checkbox with its own sentence. Never ticked for the person. */
export function ConsentRow({
  checked,
  onToggle,
  children,
  error,
  testID,
}: {
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
  error?: string;
  testID?: string;
}) {
  return (
    <View>
      <Pressable
        onPress={onToggle}
        accessibilityRole='checkbox'
        accessibilityState={{ checked }}
        testID={testID}
        style={styles.consent}
      >
        <View style={[styles.box, checked && styles.boxOn, error ? styles.boxError : null]}>
          {checked ? <Text style={styles.tick}>✓</Text> : null}
        </View>
        <Text style={styles.consentText}>{children}</Text>
      </Pressable>
      {error ? (
        <Text style={styles.error} accessibilityRole='alert' accessibilityLiveRegion='polite'>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export type StepState = 'done' | 'current' | 'todo';

/** The path of the page: Scanne, Inscris-toi, Rejoins. */
export function Stepper({ steps }: { steps: { label: string; state: StepState }[] }) {
  const current = steps.findIndex((step) => step.state === 'current');
  const position = current === -1 ? steps.length : current + 1;
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityLabel={`Étape ${position} sur ${steps.length} : ${steps[position - 1]?.label ?? ''}`}
    >
      {steps.map((step, index) => (
        <View key={step.label} style={styles.step}>
          <View
            style={[
              styles.dot,
              step.state === 'current' && styles.dotCurrent,
              step.state === 'done' && styles.dotDone,
            ]}
          >
            <Text style={[styles.dotText, step.state !== 'todo' && styles.dotTextOn]}>
              {step.state === 'done' ? '✓' : index + 1}
            </Text>
          </View>
          <Text style={[styles.stepLabel, step.state === 'current' && styles.stepLabelOn]}>
            {step.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { ...typography.bodySmall, color: colors.mutedStrong, fontWeight: '700' },
  optional: { color: colors.muted, fontWeight: '400' },
  input: {
    minHeight: touch.button,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineBright,
    backgroundColor: colors.surfaceStrong,
    color: colors.text,
    fontSize: 16,
  },
  inputError: { borderColor: colors.danger },
  error: { ...typography.bodySmall, color: colors.danger },
  hint: { ...typography.caption, color: colors.muted },
  consent: {
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  box: {
    width: 26,
    height: 26,
    marginTop: 1,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.pinkAction, borderColor: colors.pink },
  boxError: { borderColor: colors.danger },
  tick: { color: colors.onAccent, fontWeight: '900', fontSize: 15 },
  consentText: { ...typography.bodySmall, color: colors.mutedStrong, flex: 1 },
  stepper: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  dot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotCurrent: { borderColor: colors.pink, backgroundColor: colors.pinkAction },
  dotDone: { borderColor: colors.pink, backgroundColor: colors.pinkWash },
  dotText: { color: colors.muted, fontWeight: '900', fontSize: 13 },
  dotTextOn: { color: colors.text },
  stepLabel: { ...typography.caption, color: colors.muted, textAlign: 'center' },
  stepLabelOn: { color: colors.text, fontWeight: '900' },
});
