import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { FormField, Notice, PrimaryButton, proStyles } from '../../components/pro/ProParts';
import { useAddVenuePhoto, useRemoveVenuePhoto, useUpdateVenue } from '../../hooks';
import { pickPhoto } from '../../lib/pickPhoto';
import { validateVenue, VENUE_LIMITS, type VenueDraft } from '../../lib/pro';
import { describeError, PhotoUploadError, venuePhotoUrl, type Venue } from '../../services';
import { colors, radius } from '../../theme';
import { ProGate, type ProNavigation } from './ProGate';

export function ProVenueScreen({ navigation }: { navigation: ProNavigation }) {
  return (
    <ProGate
      navigation={navigation}
      title='Fiche établissement'
      subtitle='Ce que les utilisateurs voient de ton lieu.'
    >
      {(venue) => <VenueForm key={venue.id} venue={venue} />}
    </ProGate>
  );
}

function VenueForm({ venue }: { venue: Venue }) {
  const save = useUpdateVenue(venue.id);
  const addPhoto = useAddVenuePhoto(venue);
  const removePhoto = useRemoveVenuePhoto(venue);
  const [draft, setDraft] = useState<VenueDraft>({
    name: venue.name,
    description: venue.description,
    address: venue.address,
    hours: venue.hours,
    vibe: venue.vibe,
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const set = (key: keyof VenueDraft) => (value: string) => {
    setSaved(false);
    setError(null);
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const busyPhoto = addPhoto.isPending || removePhoto.isPending;

  const submit = async () => {
    const problem = validateVenue(draft);
    if (problem) {
      setError(problem);
      return;
    }
    try {
      await save.mutateAsync(draft);
      setSaved(true);
    } catch (failure) {
      setError(`${describeError(failure).message} Ta fiche n’a pas été enregistrée.`);
    }
  };

  const add = async () => {
    if (busyPhoto) return;
    setPhotoNotice(null);
    try {
      const picked = await pickPhoto();
      if (picked.status === 'cancelled') return;
      if (picked.status === 'refused') {
        setPhotoNotice({ kind: 'error', text: picked.message });
        return;
      }
      await addPhoto.mutateAsync({ uri: picked.uri, mimeType: picked.mimeType });
      setPhotoNotice({ kind: 'success', text: 'Photo ajoutée.' });
    } catch (failure) {
      setPhotoNotice({
        kind: 'error',
        text:
          failure instanceof PhotoUploadError
            ? failure.message
            : `${describeError(failure).message} La photo n’a pas été ajoutée.`,
      });
    }
  };

  const remove = async (path: string) => {
    if (busyPhoto) return;
    setPhotoNotice(null);
    try {
      await removePhoto.mutateAsync(path);
      setPhotoNotice({ kind: 'success', text: 'Photo supprimée.' });
    } catch (failure) {
      setPhotoNotice({
        kind: 'error',
        text: `${describeError(failure).message} La photo n’a pas été supprimée.`,
      });
    }
  };

  return (
    <>
      <View style={proStyles.card}>
        <Text style={proStyles.cardTitle}>Photos</Text>
        <View style={styles.photos}>
          {venue.photo_paths.map((path) => (
            <View key={path} style={styles.photoBox}>
              <Image
                source={{ uri: venuePhotoUrl(path) }}
                style={styles.photo}
                resizeMode='cover'
              />
              <Pressable
                onPress={() => void remove(path)}
                disabled={busyPhoto}
                accessibilityRole='button'
                accessibilityLabel='Supprimer cette photo'
                style={styles.remove}
              >
                <Text style={styles.removeText}>×</Text>
              </Pressable>
            </View>
          ))}
          {venue.photo_paths.length < VENUE_LIMITS.photos ? (
            <Pressable
              onPress={() => void add()}
              disabled={busyPhoto}
              accessibilityRole='button'
              accessibilityLabel='Ajouter une photo'
              testID='venue-add-photo'
              style={[styles.photoBox, styles.add, busyPhoto && styles.off]}
            >
              <Text style={styles.addPlus}>{busyPhoto ? '…' : '+'}</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={proStyles.muted}>
          {venue.photo_paths.length} / {VENUE_LIMITS.photos} photos · JPG, PNG ou WebP, 5 Mo
          maximum. La première sert de visuel.
        </Text>
        {photoNotice ? <Notice kind={photoNotice.kind} text={photoNotice.text} /> : null}
      </View>

      <FormField
        label='Nom'
        value={draft.name}
        onChangeText={set('name')}
        maxLength={VENUE_LIMITS.name}
        disabled={save.isPending}
      />
      <FormField
        label='Description'
        value={draft.description}
        onChangeText={set('description')}
        multiline
        maxLength={VENUE_LIMITS.description}
        placeholder='Présente ton lieu en quelques phrases'
        disabled={save.isPending}
      />
      <FormField
        label='Adresse'
        value={draft.address}
        onChangeText={set('address')}
        maxLength={VENUE_LIMITS.address}
        disabled={save.isPending}
      />
      <FormField
        label='Horaires'
        value={draft.hours}
        onChangeText={set('hours')}
        multiline
        maxLength={VENUE_LIMITS.hours}
        placeholder='Ex. Jeudi à samedi, 18h – 2h'
        disabled={save.isPending}
      />
      <FormField
        label='Ambiance'
        value={draft.vibe}
        onChangeText={set('vibe')}
        maxLength={VENUE_LIMITS.vibe}
        placeholder='Ex. Cocktails, DJ sets, terrasse'
        disabled={save.isPending}
      />
      {error ? <Notice kind='error' text={error} /> : null}
      {saved ? <Notice kind='success' text='Fiche enregistrée.' /> : null}
      <PrimaryButton
        label='Enregistrer la fiche'
        onPress={() => void submit()}
        busy={save.isPending}
        testID='venue-save'
      />
    </>
  );
}

const styles = StyleSheet.create({
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoBox: { width: 92, height: 92, borderRadius: radius.md, overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  remove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: colors.scrimStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { color: colors.text, fontSize: 20, lineHeight: 22 },
  add: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlus: { color: colors.pink, fontSize: 30 },
  off: { opacity: 0.5 },
});
