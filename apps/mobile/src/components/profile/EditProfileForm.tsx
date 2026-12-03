import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  BIO_MAX,
  FAVORITE_OUTING_CHOICES,
  GENDER_CHOICES,
  INTEREST_CHOICES,
  MAX_FAVORITE_PLACES,
  MAX_INTERESTS,
  NAME_MAX,
  OCCUPATION_MAX,
  SEEKING_CHOICES,
  validateField,
} from '../../lib/profileFields';
import { PILOT_ZONES } from '../../lib/zones';
import { useProfileDrafts } from '../../state/useProfileDrafts';
import { colors, radius } from '../../theme';
import { Dropdown, MultiSelect } from '../ui';

export type ProfileFormValues = {
  firstName: string;
  bio: string;
  zoneSlug: string;
  gender: string;
  seeking: string;
  occupation: string;
  favoriteOuting: string;
  interests: string[];
  favoritePlaces: string[];
};

/**
 * The profile edit form: text typed is kept as a draft until the server confirmed the save, the
 * choices are dropdowns, and one Save sends only what changed. A failure keeps the form open.
 */
export function EditProfileForm({
  initial,
  placeNames,
  onSave,
  onClose,
}: {
  initial: ProfileFormValues;
  /** Places of the person's city that can be picked as favourites. */
  placeNames: string[];
  /** Receives only the changed fields; must resolve once the change is really saved. */
  onSave: (changes: Partial<ProfileFormValues>) => Promise<void>;
  onClose: () => void;
}) {
  const drafts = useProfileDrafts((state) => state.drafts);
  const setDraft = useProfileDrafts((state) => state.setDraft);
  const clearAll = useProfileDrafts((state) => state.clearAll);
  const firstName = drafts.first_name ?? initial.firstName;
  const bio = drafts.bio ?? initial.bio;
  const [zoneSlug, setZoneSlug] = useState(initial.zoneSlug);
  const [gender, setGender] = useState(initial.gender);
  const [seeking, setSeeking] = useState(initial.seeking);
  const [occupation, setOccupation] = useState(initial.occupation);
  const [favoriteOuting, setFavoriteOuting] = useState(initial.favoriteOuting);
  const [interests, setInterests] = useState<string[]>(initial.interests);
  const [favoritePlaces, setFavoritePlaces] = useState<string[]>(initial.favoritePlaces);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ first_name?: string; bio?: string; form?: string }>({});

  const changes: Partial<ProfileFormValues> = {};
  if (firstName.trim() !== initial.firstName.trim()) changes.firstName = firstName.trim();
  if (bio.trim() !== initial.bio.trim()) changes.bio = bio.trim();
  if (zoneSlug !== initial.zoneSlug) changes.zoneSlug = zoneSlug;
  if (gender !== initial.gender) changes.gender = gender;
  if (seeking !== initial.seeking) changes.seeking = seeking;
  if (occupation.trim() !== initial.occupation.trim()) changes.occupation = occupation.trim();
  if (favoriteOuting !== initial.favoriteOuting) changes.favoriteOuting = favoriteOuting;
  if (interests.join('|') !== initial.interests.join('|')) changes.interests = interests;
  if (favoritePlaces.join('|') !== initial.favoritePlaces.join('|'))
    changes.favoritePlaces = favoritePlaces;
  // A place already chosen stays listed even when it is no longer on the map.
  const placeOptions = [...new Set([...initial.favoritePlaces, ...placeNames])].map((name) => ({
    value: name,
    label: name,
  }));
  const dirty = Object.keys(changes).length > 0;

  const cancel = () => {
    if (saving) return;
    clearAll();
    onClose();
  };

  const save = async () => {
    if (saving) return;
    const nameProblem = validateField('first_name', firstName);
    const bioProblem = validateField('bio', bio);
    if (nameProblem || bioProblem) {
      setErrors({ first_name: nameProblem ?? undefined, bio: bioProblem ?? undefined });
      return;
    }
    if (!dirty) {
      cancel();
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSave(changes);
      clearAll();
      onClose();
    } catch (failure) {
      setErrors({
        form: failure instanceof Error ? failure.message : 'Enregistrement impossible.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.form} testID='edit-profile-form'>
      <View style={styles.field}>
        <Text style={styles.label}>Prénom</Text>
        <TextInput
          value={firstName}
          onChangeText={(text) => {
            setErrors((current) => ({ ...current, first_name: undefined, form: undefined }));
            setDraft('first_name', text);
          }}
          editable={!saving}
          maxLength={NAME_MAX}
          placeholder='Ton prénom'
          placeholderTextColor={colors.muted}
          accessibilityLabel='Prénom'
          autoCapitalize='words'
          style={[styles.input, errors.first_name ? styles.inputError : null]}
        />
        {errors.first_name ? (
          <Text style={styles.error} accessibilityRole='alert'>
            {errors.first_name}
          </Text>
        ) : null}
      </View>

      <Dropdown
        label='Ma zone'
        value={zoneSlug}
        options={PILOT_ZONES.map((zone) => ({ value: zone.slug, label: zone.name }))}
        onChange={setZoneSlug}
        placeholder='Choisir ma zone'
        disabled={saving}
        testID='edit-zone'
      />
      <Dropdown
        label='Je suis'
        value={gender}
        options={GENDER_CHOICES}
        onChange={setGender}
        disabled={saving}
        testID='edit-gender'
      />
      <Dropdown
        label='Je cherche'
        value={seeking}
        options={SEEKING_CHOICES}
        onChange={setSeeking}
        disabled={saving}
        testID='edit-seeking'
      />

      <View style={styles.field}>
        <Text style={styles.label}>Présentation</Text>
        <TextInput
          value={bio}
          onChangeText={(text) => {
            setErrors((current) => ({ ...current, bio: undefined, form: undefined }));
            setDraft('bio', text);
          }}
          editable={!saving}
          multiline
          maxLength={BIO_MAX}
          placeholder='Quelques mots sur toi'
          placeholderTextColor={colors.muted}
          accessibilityLabel='Présentation'
          style={[styles.input, styles.multiline, errors.bio ? styles.inputError : null]}
        />
        <View style={styles.meta}>
          {errors.bio ? (
            <Text style={styles.error} accessibilityRole='alert'>
              {errors.bio}
            </Text>
          ) : dirty && !saving ? (
            <Text style={styles.unsaved}>Modifications non enregistrées</Text>
          ) : (
            <View />
          )}
          <Text style={styles.counter}>
            {bio.length}/{BIO_MAX}
          </Text>
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Dans la vie (facultatif)</Text>
        <TextInput
          value={occupation}
          onChangeText={setOccupation}
          editable={!saving}
          maxLength={OCCUPATION_MAX}
          placeholder='Études, métier…'
          placeholderTextColor={colors.muted}
          accessibilityLabel='Dans la vie'
          style={styles.input}
        />
      </View>
      <Dropdown
        label='Sortie préférée'
        value={favoriteOuting}
        options={[
          { value: '', label: 'Aucune' },
          ...FAVORITE_OUTING_CHOICES.map((choice) => ({ value: choice, label: choice })),
        ]}
        onChange={setFavoriteOuting}
        placeholder='Aucune'
        disabled={saving}
        testID='edit-outing'
      />
      <MultiSelect
        label='Centres d’intérêt'
        values={interests}
        options={INTEREST_CHOICES.map((choice) => ({ value: choice, label: choice }))}
        onChange={setInterests}
        max={MAX_INTERESTS}
        disabled={saving}
        testID='edit-interests'
      />
      <MultiSelect
        label='Lieux préférés'
        values={favoritePlaces}
        options={placeOptions}
        onChange={setFavoritePlaces}
        max={MAX_FAVORITE_PLACES}
        disabled={saving || placeOptions.length === 0}
        helper={placeOptions.length ? 'Visibles sur ton profil.' : 'Aucun lieu disponible ici.'}
        testID='edit-places'
      />

      {errors.form ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {errors.form}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          onPress={cancel}
          disabled={saving}
          accessibilityRole='button'
          style={styles.cancel}
        >
          <Text style={styles.cancelText}>Annuler</Text>
        </Pressable>
        <Pressable
          onPress={() => void save()}
          disabled={saving}
          accessibilityRole='button'
          accessibilityState={{ busy: saving, disabled: saving }}
          style={[styles.save, saving && styles.saving]}
        >
          <Text style={styles.saveText}>
            {saving ? 'Enregistrement…' : errors.form ? 'Réessayer' : 'Enregistrer'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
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
  inputError: { borderColor: colors.danger },
  multiline: { minHeight: 112, paddingTop: 14, textAlignVertical: 'top' },
  meta: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  unsaved: { color: colors.goldLight, fontSize: 12, fontWeight: '700' },
  counter: { color: colors.muted, fontSize: 12 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 10 },
  cancel: {
    flex: 1,
    minHeight: 50,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  save: {
    flex: 1,
    minHeight: 50,
    borderRadius: radius.pill,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saving: { opacity: 0.6 },
  saveText: { color: colors.text, fontWeight: '900', fontSize: 15 },
});
