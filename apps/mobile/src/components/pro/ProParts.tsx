import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BrandLogo } from '../BrandLogo';
import { colors, radius, spacing } from '../../theme';

/** Page frame of every TÉCAP PRO screen: back button, brand, title, scrolling body. */
export function ProPage({
  title,
  subtitle,
  onBack,
  children,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps='handled'
    >
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.back}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={styles.brand}>
          <BrandLogo size='small' />
          <Text style={styles.kicker}>TÉCAP PRO</Text>
        </View>
        <View style={styles.back} />
      </View>
      <Text style={styles.title} accessibilityRole='header'>
        {title}
      </Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {children}
    </ScrollView>
  );
}

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  maxLength,
  error,
  helper,
  disabled,
  testID,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  error?: string | null;
  helper?: string;
  disabled?: boolean;
  testID?: string;
  keyboardType?: 'default' | 'numbers-and-punctuation';
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline={multiline}
        maxLength={maxLength}
        editable={!disabled}
        accessibilityLabel={label}
        keyboardType={keyboardType}
        testID={testID}
        style={[styles.input, multiline && styles.multiline, error ? styles.inputError : null]}
      />
      {error ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {error}
        </Text>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  busy,
  disabled,
  testID,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const off = busy || disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole='button'
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      testID={testID}
      style={[styles.primary, off && styles.off]}
    >
      <Text style={styles.primaryText}>{busy ? 'Enregistrement…' : label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  danger,
  disabled,
  testID,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole='button'
      testID={testID}
      style={[styles.secondary, danger && styles.danger, disabled && styles.off]}
    >
      <Text style={[styles.secondaryText, danger && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

export function Notice({ kind, text }: { kind: 'success' | 'error' | 'info'; text: string }) {
  return (
    <Text
      accessibilityRole={kind === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion='polite'
      style={[
        styles.notice,
        kind === 'error' && styles.noticeError,
        kind === 'info' && styles.noticeInfo,
      ]}
    >
      {text}
    </Text>
  );
}

export const proStyles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 16,
    gap: 10,
  },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '900' },
  body: { color: colors.mutedStrong, fontSize: 14, lineHeight: 20 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  tag: {
    alignSelf: 'flex-start',
    color: colors.goldLight,
    fontSize: 12,
    fontWeight: '800',
    borderWidth: 1,
    borderColor: colors.goldSoft,
    backgroundColor: colors.goldWash,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  tagOff: { color: colors.mutedStrong, borderColor: colors.line, backgroundColor: 'transparent' },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  container: { padding: spacing.lg, paddingTop: 20, paddingBottom: 60, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.text, fontSize: 32 },
  brand: { alignItems: 'center', gap: 2 },
  kicker: { color: colors.goldLight, fontSize: 12, letterSpacing: 1, fontWeight: '800' },
  title: { color: colors.text, fontSize: 26, lineHeight: 31, fontWeight: '900' },
  subtitle: { color: colors.mutedStrong, fontSize: 14, lineHeight: 20, marginTop: -6 },
  field: { gap: 6 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600', paddingHorizontal: 4 },
  input: {
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  multiline: { minHeight: 104, paddingTop: 14, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  helper: { color: colors.muted, fontSize: 12, lineHeight: 17, paddingHorizontal: 4 },
  primary: {
    minHeight: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.pinkAction,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryText: { color: colors.text, fontSize: 16, fontWeight: '900' },
  secondary: {
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  secondaryText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  danger: { borderColor: colors.danger },
  dangerText: { color: colors.danger },
  off: { opacity: 0.55 },
  notice: { color: colors.green, fontSize: 14, lineHeight: 20 },
  noticeError: { color: colors.danger },
  noticeInfo: { color: colors.mutedStrong },
});
