import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { useCreateOwnProfile } from '../hooks';
import { isAdult, parseBirthDate } from '../lib/age';
import { DEFAULT_ZONE, PILOT_ZONES } from '../lib/zones';
import { describeError } from '../services';
import { colors, radius, spacing } from '../theme';

export type ProfileSetupInput = { firstName: string; birthDate: string; zoneSlug: string };

/** Returns a French error message, or null when the input can be submitted. */
export function validateProfileSetup(input: {
  firstName: string;
  birthDate: string;
  confirmedAdult: boolean;
  now?: Date;
}): string | null {
  const firstName = input.firstName.trim();
  if (firstName.length < 1 || firstName.length > 40) return 'Entre ton prénom (40 caractères max).';
  const iso = parseBirthDate(input.birthDate);
  if (!iso) return 'Entre ta date de naissance au format JJ/MM/AAAA.';
  if (!isAdult(iso, input.now)) return 'TÉCAP est réservé aux personnes de 18 ans ou plus.';
  if (!input.confirmedAdult) return 'Confirme que tu as 18 ans ou plus.';
  return null;
}

/**
 * Shown once, on first sign-in. The profile is built only from what the person types: nothing
 * is invented for them, and 18+ is checked here and again by the server.
 */
export function ProfileSetupScreen({ onSignOut }: { onSignOut: () => void }) {
  const createProfile = useCreateOwnProfile();
  const [firstName, setFirstName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [zoneSlug, setZoneSlug] = useState(DEFAULT_ZONE.slug);
  const [confirmedAdult, setConfirmedAdult] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    const problem = validateProfileSetup({ firstName, birthDate, confirmedAdult });
    setFormError(problem);
    if (problem) return;
    const zone = PILOT_ZONES.find((item) => item.slug === zoneSlug) ?? DEFAULT_ZONE;
    try {
      await createProfile.mutateAsync({
        firstName: firstName.trim(),
        birthDate: parseBirthDate(birthDate)!,
        city: zone.name,
        citySlug: zone.slug,
      });
    } catch (error) {
      setFormError(describeError(error).message);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps='handled'>
        <BrandLogo size='medium' />
        <Text style={styles.title}>Crée ton profil</Text>
        <Text style={styles.subtitle}>
          Trois infos pour commencer. Tu pourras tout modifier ensuite.
        </Text>

        <Text style={styles.label}>Prénom</Text>
        <TextInput
          value={firstName}
          onChangeText={setFirstName}
          placeholder='Ton prénom'
          placeholderTextColor={colors.muted}
          autoCapitalize='words'
          maxLength={40}
          editable={!createProfile.isPending}
          accessibilityLabel='Prénom'
          style={styles.input}
        />

        <Text style={styles.label}>Date de naissance</Text>
        <TextInput
          value={birthDate}
          onChangeText={setBirthDate}
          placeholder='JJ/MM/AAAA'
          placeholderTextColor={colors.muted}
          keyboardType='numbers-and-punctuation'
          editable={!createProfile.isPending}
          accessibilityLabel='Date de naissance'
          style={styles.input}
        />

        <Text style={styles.label}>Ta zone</Text>
        <View style={styles.zones}>
          {PILOT_ZONES.map((zone) => (
            <Pressable
              key={zone.slug}
              onPress={() => setZoneSlug(zone.slug)}
              accessibilityRole='radio'
              accessibilityState={{ selected: zoneSlug === zone.slug }}
              style={[styles.zone, zoneSlug === zone.slug && styles.zoneOn]}
            >
              <Text style={[styles.zoneText, zoneSlug === zone.slug && styles.zoneTextOn]}>
                {zone.name}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={() => setConfirmedAdult((value) => !value)}
          style={styles.checkRow}
          accessibilityRole='checkbox'
          accessibilityState={{ checked: confirmedAdult }}
        >
          <View style={[styles.checkbox, confirmedAdult && styles.checkboxOn]}>
            {confirmedAdult && <Text style={styles.check}>✓</Text>}
          </View>
          <Text style={styles.legal}>Je confirme avoir 18 ans ou plus.</Text>
        </Pressable>

        {formError ? (
          <Text style={styles.error} accessibilityRole='alert'>
            {formError}
          </Text>
        ) : null}

        <Pressable
          disabled={createProfile.isPending}
          onPress={() => void submit()}
          accessibilityRole='button'
          style={styles.button}
        >
          <Text style={styles.buttonText}>
            {createProfile.isPending ? 'Création…' : 'Créer mon profil'}
          </Text>
        </Pressable>
        <Pressable onPress={onSignOut} accessibilityRole='button' style={styles.textButton}>
          <Text style={styles.textButtonLabel}>Utiliser un autre compte</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.canvas },
  container: { padding: spacing.xl, paddingTop: 64, gap: spacing.sm },
  title: { color: colors.text, fontSize: 30, fontWeight: '800', marginTop: spacing.lg },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22, marginBottom: spacing.md },
  label: { color: colors.mutedStrong, fontSize: 13, fontWeight: '700', marginTop: spacing.sm },
  input: {
    minHeight: 48,
    backgroundColor: colors.surface,
    color: colors.text,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  zones: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  zone: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  zoneOn: { backgroundColor: colors.pinkAction, borderColor: colors.pink },
  zoneText: { color: colors.mutedStrong, fontWeight: '700' },
  zoneTextOn: { color: colors.text },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginTop: 8 },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1, borderColor: colors.muted },
  checkboxOn: { backgroundColor: colors.ivory, borderColor: colors.ivory },
  check: { color: colors.ivoryText, textAlign: 'center', fontWeight: '900' },
  legal: { color: colors.mutedStrong, flex: 1, fontSize: 14 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  button: {
    minHeight: 48,
    backgroundColor: colors.ivory,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
  },
  buttonText: { color: colors.ivoryText, fontWeight: '800', fontSize: 16 },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  textButtonLabel: { color: colors.pinkLight, fontWeight: '700' },
});
