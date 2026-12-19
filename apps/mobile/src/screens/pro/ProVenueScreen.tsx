import { useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  FormField,
  Notice,
  PrimaryButton,
  proStyles,
  SecondaryButton,
} from '../../components/pro/ProParts';
import { Pill } from '../../components/ui';
import { VenueSheet } from '../../components/venue/VenueSheet';
import {
  useAddVenuePhoto,
  useRemoveVenueLogo,
  useRemoveVenuePhoto,
  useSetVenueLogo,
  useUpdateVenue,
} from '../../hooks';
import { pickPhoto } from '../../lib/pickPhoto';
import {
  CATEGORIES,
  categoryLabel,
  directionsUrl,
  nudgePosition,
  parseCoordinates,
  validateVenue,
  VENUE_LIMITS,
  type VenueDraft,
} from '../../lib/pro';
import { locateVenueHere } from '../../lib/venueLocation';
import { describeError, PhotoUploadError, venuePhotoUrl, type PartnerVenue } from '../../services';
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

function VenueForm({ venue }: { venue: PartnerVenue }) {
  // Only an owner edits the sheet; staff see it and manage events and offers.
  const readOnly = venue.member_role === 'staff';
  const save = useUpdateVenue(venue.id);
  const addPhoto = useAddVenuePhoto(venue);
  const removePhoto = useRemoveVenuePhoto(venue);
  const setLogo = useSetVenueLogo(venue);
  const removeLogo = useRemoveVenueLogo(venue);
  const [draft, setDraft] = useState<VenueDraft>({
    name: venue.name,
    description: venue.description,
    address: venue.address,
    hours: venue.hours,
    vibe: venue.vibe,
    category: venue.category,
    phone: venue.phone,
    website: venue.website,
    practicalInfo: venue.practical_info,
    latitude: venue.latitude,
    longitude: venue.longitude,
  });
  const [showPreview, setShowPreview] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [logoNotice, setLogoNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const set =
    (
      key:
        | 'name'
        | 'description'
        | 'address'
        | 'hours'
        | 'vibe'
        | 'phone'
        | 'website'
        | 'practicalInfo',
    ) =>
    (value: string) => {
      setSaved(false);
      setError(null);
      setDraft((current) => ({ ...current, [key]: value }));
    };
  const busyPhoto = addPhoto.isPending || removePhoto.isPending;
  const busyLogo = setLogo.isPending || removeLogo.isPending;

  const placeHere = async () => {
    setLocating(true);
    setLocationNotice(null);
    const here = await locateVenueHere();
    setLocating(false);
    if (here.status === 'ok') {
      setSaved(false);
      setDraft((current) => ({ ...current, latitude: here.latitude, longitude: here.longitude }));
      setLocationNotice({
        kind: 'success',
        text: 'Position relevée. Enregistre la fiche pour l’afficher sur la carte.',
      });
    } else {
      setLocationNotice({
        kind: 'error',
        text:
          here.status === 'denied'
            ? 'La localisation est refusée : autorise-la dans les réglages, ou garde ta fiche sans repère.'
            : `Position indisponible. ${here.message}`,
      });
    }
  };

  const chooseLogo = async () => {
    if (busyLogo) return;
    setLogoNotice(null);
    try {
      const picked = await pickPhoto();
      if (picked.status === 'cancelled') return;
      if (picked.status === 'refused') {
        setLogoNotice({ kind: 'error', text: picked.message });
        return;
      }
      await setLogo.mutateAsync({ uri: picked.uri, mimeType: picked.mimeType });
      setLogoNotice({ kind: 'success', text: 'Logo enregistré.' });
    } catch (failure) {
      setLogoNotice({
        kind: 'error',
        text:
          failure instanceof PhotoUploadError
            ? failure.message
            : `${describeError(failure).message} Le logo n’a pas été enregistré.`,
      });
    }
  };

  const dropLogo = async () => {
    if (busyLogo) return;
    setLogoNotice(null);
    try {
      await removeLogo.mutateAsync();
      setLogoNotice({ kind: 'success', text: 'Logo retiré.' });
    } catch (failure) {
      setLogoNotice({
        kind: 'error',
        text: `${describeError(failure).message} Le logo n’a pas été retiré.`,
      });
    }
  };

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

  const sheet = {
    name: draft.name.trim(),
    categoryLabel: categoryLabel(draft.category),
    address: draft.address.trim(),
    description: draft.description.trim(),
    hours: draft.hours.trim(),
    vibe: draft.vibe.trim(),
    practicalInfo: draft.practicalInfo.trim(),
    phone: draft.phone.trim(),
    website: draft.website.trim(),
    logoUrl: venue.logo_path ? venuePhotoUrl(venue.logo_path) : null,
    photoUrls: venue.photo_paths.map(venuePhotoUrl),
    position:
      draft.latitude !== null && draft.longitude !== null
        ? { latitude: draft.latitude, longitude: draft.longitude }
        : null,
  };

  return (
    <>
      {readOnly ? (
        <Notice
          kind='error'
          text='Seul le propriétaire du compte modifie la fiche. Tu peux la consulter et gérer les événements et les offres.'
        />
      ) : null}
      <SecondaryButton
        label={showPreview ? 'Masquer l’aperçu' : 'Aperçu : comme les utilisateurs te voient'}
        onPress={() => setShowPreview((value) => !value)}
        testID='venue-preview-toggle'
      />
      {showPreview ? <VenueSheet venue={sheet} testID='venue-preview' /> : null}

      <View style={proStyles.card}>
        <Text style={proStyles.cardTitle}>Logo</Text>
        <View style={styles.logoRow}>
          {venue.logo_path ? (
            <Image
              source={{ uri: venuePhotoUrl(venue.logo_path) }}
              style={styles.logo}
              resizeMode='cover'
              accessibilityLabel='Logo actuel'
            />
          ) : (
            <Text style={proStyles.muted}>Pas encore de logo.</Text>
          )}
        </View>
        {!readOnly ? (
          <>
            <SecondaryButton
              label={busyLogo ? '…' : venue.logo_path ? 'Changer le logo' : 'Ajouter un logo'}
              onPress={() => void chooseLogo()}
              disabled={busyLogo}
              testID='venue-logo-pick'
            />
            {venue.logo_path ? (
              <SecondaryButton
                label='Retirer le logo'
                danger
                onPress={() => void dropLogo()}
                disabled={busyLogo}
              />
            ) : null}
          </>
        ) : null}
        {logoNotice ? <Notice kind={logoNotice.kind} text={logoNotice.text} /> : null}
      </View>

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
                disabled={busyPhoto || readOnly}
                accessibilityRole='button'
                accessibilityLabel='Supprimer cette photo'
                style={styles.remove}
              >
                <Text style={styles.removeText}>×</Text>
              </Pressable>
            </View>
          ))}
          {!readOnly && venue.photo_paths.length < VENUE_LIMITS.photos ? (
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
        disabled={save.isPending || readOnly}
      />
      <FormField
        label='Description'
        value={draft.description}
        onChangeText={set('description')}
        multiline
        maxLength={VENUE_LIMITS.description}
        placeholder='Présente ton lieu en quelques phrases'
        disabled={save.isPending || readOnly}
      />
      <FormField
        label='Adresse'
        value={draft.address}
        onChangeText={set('address')}
        maxLength={VENUE_LIMITS.address}
        disabled={save.isPending || readOnly}
      />
      <FormField
        label='Horaires'
        value={draft.hours}
        onChangeText={set('hours')}
        multiline
        maxLength={VENUE_LIMITS.hours}
        placeholder='Ex. Jeudi à samedi, 18h – 2h'
        disabled={save.isPending || readOnly}
      />
      <FormField
        label='Ambiance'
        value={draft.vibe}
        onChangeText={set('vibe')}
        maxLength={VENUE_LIMITS.vibe}
        placeholder='Ex. Cocktails, DJ sets, terrasse'
        disabled={save.isPending || readOnly}
      />
      <View style={proStyles.card}>
        <Text style={proStyles.cardTitle}>Catégorie</Text>
        <View style={styles.pills} accessibilityRole='radiogroup'>
          {CATEGORIES.map((item) => (
            <Pill
              key={item.key}
              label={item.label}
              role='radio'
              selected={draft.category === item.key}
              disabled={readOnly || save.isPending}
              onPress={() => {
                setSaved(false);
                setDraft((current) => ({ ...current, category: item.key }));
              }}
              testID={`venue-category-${item.key}`}
            />
          ))}
        </View>
      </View>
      <FormField
        label='Téléphone'
        value={draft.phone}
        onChangeText={set('phone')}
        maxLength={VENUE_LIMITS.phone}
        keyboardType='numbers-and-punctuation'
        disabled={save.isPending || readOnly}
        testID='venue-phone'
      />
      <FormField
        label='Site internet'
        value={draft.website}
        onChangeText={set('website')}
        maxLength={VENUE_LIMITS.website}
        placeholder='https://…'
        disabled={save.isPending || readOnly}
        testID='venue-website'
      />
      <FormField
        label='Infos pratiques'
        value={draft.practicalInfo}
        onChangeText={set('practicalInfo')}
        multiline
        maxLength={VENUE_LIMITS.practicalInfo}
        placeholder='Ex. Terrasse chauffée, accès PMR, parking à 100 m'
        disabled={save.isPending || readOnly}
        testID='venue-practical'
      />
      <View style={proStyles.card} testID='venue-position'>
        <Text style={proStyles.cardTitle}>Position sur la carte</Text>
        <Text style={proStyles.muted}>
          {draft.latitude !== null
            ? 'Ton lieu a un repère sur la carte.'
            : 'Pas de repère : ton lieu n’apparaît pas encore sur la carte.'}{' '}
          Place-le depuis ton établissement (position de l’appareil), puis ajuste-le si besoin.
        </Text>
        {!readOnly ? (
          <>
            <SecondaryButton
              label={locating ? 'Localisation…' : 'Placer le repère ici'}
              onPress={() => void placeHere()}
              disabled={locating || save.isPending}
              testID='venue-locate'
            />
            {draft.latitude !== null ? (
              <SecondaryButton
                label='Retirer le repère'
                danger
                onPress={() => {
                  setSaved(false);
                  setDraft((current) => ({ ...current, latitude: null, longitude: null }));
                }}
                testID='venue-unlocate'
              />
            ) : null}
          </>
        ) : null}
        {!readOnly ? (
          <PinAdjust
            position={
              draft.latitude !== null && draft.longitude !== null
                ? { latitude: draft.latitude, longitude: draft.longitude }
                : null
            }
            disabled={save.isPending}
            onChange={(position) => {
              setSaved(false);
              setLocationNotice(null);
              setDraft((current) => ({ ...current, ...position }));
            }}
          />
        ) : null}
        {locationNotice ? <Notice kind={locationNotice.kind} text={locationNotice.text} /> : null}
      </View>
      {error ? <Notice kind='error' text={error} /> : null}
      {saved ? <Notice kind='success' text='Fiche enregistrée.' /> : null}
      {!readOnly ? (
        <PrimaryButton
          label='Enregistrer la fiche'
          onPress={() => void submit()}
          busy={save.isPending}
          testID='venue-save'
        />
      ) : null}
    </>
  );
}

const STEP_METRES = 10;
const MOVES = [
  { label: '↑ Nord', north: STEP_METRES, east: 0 },
  { label: '↓ Sud', north: -STEP_METRES, east: 0 },
  { label: '← Ouest', north: 0, east: -STEP_METRES },
  { label: '→ Est', north: 0, east: STEP_METRES },
];

/**
 * Fine tuning of the pin without any geocoding service: nudge it by a few metres, paste the
 * coordinates copied from a map application, and check the result on a public map.
 */
function PinAdjust({
  position,
  disabled,
  onChange,
}: {
  position: { latitude: number; longitude: number } | null;
  disabled: boolean;
  onChange: (position: { latitude: number; longitude: number }) => void;
}) {
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const apply = () => {
    const parsed = parseCoordinates(text);
    setInvalid(!parsed);
    if (!parsed) return;
    setText('');
    onChange(parsed);
  };
  return (
    <View style={styles.adjust}>
      {position ? (
        <>
          <Text style={proStyles.muted} testID='venue-coordinates'>
            {position.latitude}, {position.longitude}
          </Text>
          <View style={styles.pills}>
            {MOVES.map((move) => (
              <Pill
                key={move.label}
                label={move.label}
                selected={false}
                disabled={disabled}
                onPress={() => onChange(nudgePosition(position, move.north, move.east))}
                testID={`venue-nudge-${move.north}-${move.east}`}
              />
            ))}
          </View>
          <Text style={proStyles.muted}>Chaque appui déplace le repère de {STEP_METRES} m.</Text>
          <SecondaryButton
            label='Vérifier sur la carte'
            onPress={() =>
              void Linking.openURL(directionsUrl(position.latitude, position.longitude))
            }
            testID='venue-check-map'
          />
        </>
      ) : null}
      <FormField
        label='Ou colle des coordonnées'
        value={text}
        onChangeText={(value) => {
          setText(value);
          setInvalid(false);
        }}
        placeholder='48.5142, -2.7658'
        error={invalid ? 'Attendu : latitude, longitude (deux nombres).' : null}
        disabled={disabled}
        testID='venue-coordinates-input'
      />
      {text.trim() ? (
        <SecondaryButton
          label='Utiliser ces coordonnées'
          onPress={apply}
          disabled={disabled}
          testID='venue-coordinates-apply'
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  adjust: { gap: 10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  logoRow: { flexDirection: 'row', alignItems: 'center' },
  logo: { width: 72, height: 72, borderRadius: radius.md },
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
