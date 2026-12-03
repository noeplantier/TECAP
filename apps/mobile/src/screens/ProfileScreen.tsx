import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { BlockedPeople } from '../components/profile/BlockedPeople';
import { EditProfileForm, type ProfileFormValues } from '../components/profile/EditProfileForm';
import { DeleteAccountSheet } from '../components/profile/DeleteAccountSheet';
import { MyTecapRecap } from '../components/profile/MyTecapRecap';
import { PhotoCaptions } from '../components/profile/PhotoCaptions';
import { PhotoManager, type ManagedPhoto } from '../components/profile/PhotoManager';
import { PublicPreview } from '../components/profile/PublicPreview';
import { ProfileSection } from '../components/profile/ProfileSection';
import { ReminderSettings } from '../components/profile/ReminderSettings';
import { ErrorState, LoadingState } from '../components/StateViews';
import { ToggleRow } from '../components/ui';
import {
  useAddGalleryPhoto,
  useDeleteAccount,
  useDeletePrivateLocation,
  useMapPois,
  useSetPhotoCaption,
  useOwnGallery,
  useOwnProfile,
  usePartnerVenue,
  useRemoveGalleryPhoto,
  useSetMainPhoto,
  useUpdateOwnProfile,
} from '../hooks';
import { ageFromBirthDate } from '../lib/age';
import { requestPushPermissionAndRegister, triggerDemoNotification } from '../lib/notifications';
import { pickPhoto } from '../lib/pickPhoto';
import { storyPhotos } from '../lib/profileStory';
import {
  choiceLabel,
  GENDER_CHOICES,
  normalizeGender,
  normalizeSeeking,
  SEEKING_CHOICES,
} from '../lib/profileFields';
import { isBackendEnabled } from '../lib/runtime';
import { PILOT_ZONES } from '../lib/zones';
import { goToOutings } from '../navigation/routes';
import { describeError, MAX_GALLERY_PHOTOS, PhotoUploadError, signOut } from '../services';
import { useAppStore } from '../state/useAppStore';
import { useProfileDrafts } from '../state/useProfileDrafts';
import { colors, radius, spacing } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void };
type Feedback = { kind: 'success' | 'error'; text: string };

/** Turns any failure into one honest sentence that says the change was not saved. */
function notSaved(error: unknown): Error {
  return new Error(`${describeError(error).message} Ton changement n’a pas été enregistré.`);
}

export function ProfileScreen({ navigation }: { navigation: Navigation }) {
  const ownProfile = useOwnProfile();
  const gallery = useOwnGallery();
  const setCaption = useSetPhotoCaption();
  const partnerVenue = usePartnerVenue();
  const updateProfile = useUpdateOwnProfile();
  const addPhoto = useAddGalleryPhoto();
  const removePhoto = useRemoveGalleryPhoto();
  const setMain = useSetMainPhoto();
  const deleteLocation = useDeletePrivateLocation();
  const deleteAccount = useDeleteAccount();

  const demoName = useAppStore((s) => s.profileFirstName);
  const demoPhoto = useAppStore((s) => s.profilePhoto);
  const demoCity = useAppStore((s) => s.city);
  const demoBio = useAppStore((s) => s.profileBio);
  const demoSeeking = useAppStore((s) => s.profileSeeking);
  const demoGender = useAppStore((s) => s.profileGender);
  const demoVisible = useAppStore((s) => s.discoverVisible);
  const demoOccupation = useAppStore((s) => s.profileOccupation);
  const demoFavoriteOuting = useAppStore((s) => s.profileFavoriteOuting);
  const demoInterests = useAppStore((s) => s.profileInterests);
  const demoFavoritePlaces = useAppStore((s) => s.profileFavoritePlaces);
  const demoCaption = useAppStore((s) => s.profilePhotoCaption);
  const outing = useAppStore((s) => s.outingStatus);
  const locationConsent = useAppStore((s) => s.locationConsent);
  const updateDemo = useAppStore((s) => s.updateDemoProfile);
  const setLocationConsent = useAppStore((s) => s.setLocationConsent);
  const setApproximateLocation = useAppStore((s) => s.setApproximateLocation);
  const setAuthenticated = useAppStore((s) => s.setAuthenticated);
  const resetDemo = useAppStore((s) => s.resetDemo);
  const clearDrafts = useProfileDrafts((s) => s.clearAll);

  const [editing, setEditing] = useState(false);
  const hasDrafts = useProfileDrafts((state) => Object.keys(state.drafts).length > 0);
  const showForm = editing || hasDrafts;
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<Feedback | null>(null);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [locationFeedback, setLocationFeedback] = useState<Feedback | null>(null);
  const [notificationFeedback, setNotificationFeedback] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const profile = ownProfile.data ?? null;
  const values = isBackendEnabled
    ? {
        firstName: profile?.first_name ?? '',
        city: profile?.city ?? '',
        bio: profile?.bio ?? '',
        seeking: normalizeSeeking(profile?.seeking),
        gender: normalizeGender(profile?.gender),
        visible: profile?.discover_visible ?? true,
        occupation: profile?.occupation ?? '',
        favoriteOuting: profile?.favorite_outing ?? '',
        interests: profile?.interests ?? [],
        favoritePlaces: profile?.favorite_places ?? [],
      }
    : {
        firstName: demoName,
        city: demoCity,
        bio: demoBio,
        seeking: normalizeSeeking(demoSeeking),
        gender: normalizeGender(demoGender),
        visible: demoVisible,
        occupation: demoOccupation,
        favoriteOuting: demoFavoriteOuting,
        interests: demoInterests,
        favoritePlaces: demoFavoritePlaces,
      };
  const { pois } = useMapPois(values.city);
  const placeNames = pois
    .filter((poi) => poi.city === values.city && poi.category !== 'hotspot')
    .map((poi) => poi.name);
  const age = isBackendEnabled
    ? profile?.birth_date
      ? ageFromBirthDate(profile.birth_date)
      : null
    : 25;

  const photos: ManagedPhoto[] = useMemo(
    () =>
      isBackendEnabled
        ? (gallery.data?.photos ?? [])
        : demoPhoto
          ? [{ path: 'demo-main', url: demoPhoto, isMain: true, caption: demoCaption }]
          : [],
    [demoCaption, demoPhoto, gallery.data?.photos],
  );
  const mainPhoto = photos.find((photo) => photo.isMain) ?? photos[0];
  const loadingProfile = isBackendEnabled && ownProfile.isLoading;
  const profileFailed = isBackendEnabled && ownProfile.isError && !profile;

  const saveProfile = async (changes: Partial<ProfileFormValues>) => {
    const zone = changes.zoneSlug
      ? PILOT_ZONES.find((item) => item.slug === changes.zoneSlug)
      : undefined;
    try {
      if (isBackendEnabled) {
        await updateProfile.mutateAsync({
          ...(changes.firstName !== undefined && { first_name: changes.firstName }),
          ...(changes.bio !== undefined && { bio: changes.bio }),
          ...(changes.gender !== undefined && { gender: changes.gender }),
          ...(changes.seeking !== undefined && { seeking: changes.seeking }),
          ...(zone && { city: zone.name, city_slug: zone.slug }),
          ...(changes.occupation !== undefined && { occupation: changes.occupation }),
          ...(changes.favoriteOuting !== undefined && {
            favorite_outing: changes.favoriteOuting || null,
          }),
          ...(changes.interests !== undefined && { interests: changes.interests }),
          ...(changes.favoritePlaces !== undefined && {
            favorite_places: changes.favoritePlaces,
          }),
        });
      } else {
        updateDemo({
          ...(changes.firstName !== undefined && { profileFirstName: changes.firstName }),
          ...(changes.bio !== undefined && { profileBio: changes.bio }),
          ...(changes.gender !== undefined && { profileGender: changes.gender }),
          ...(changes.seeking !== undefined && { profileSeeking: changes.seeking }),
          ...(zone && { city: zone.name }),
          ...(changes.occupation !== undefined && { profileOccupation: changes.occupation }),
          ...(changes.favoriteOuting !== undefined && {
            profileFavoriteOuting: changes.favoriteOuting,
          }),
          ...(changes.interests !== undefined && { profileInterests: changes.interests }),
          ...(changes.favoritePlaces !== undefined && {
            profileFavoritePlaces: changes.favoritePlaces,
          }),
        });
      }
    } catch (error) {
      throw notSaved(error);
    }
  };

  const changeVisibility = async () => {
    setVisibilityError(null);
    const next = !values.visible;
    try {
      if (isBackendEnabled) await updateProfile.mutateAsync({ discover_visible: next });
      else updateDemo({ discoverVisible: next });
    } catch (error) {
      setVisibilityError(`${describeError(error).message} Ta visibilité n’a pas changé.`);
    }
  };

  const photoBusy = addPhoto.isPending || removePhoto.isPending || setMain.isPending;

  const addNewPhoto = async () => {
    if (photoBusy) return;
    setPhotoFeedback(null);
    try {
      const picked = await pickPhoto();
      if (picked.status === 'cancelled') return;
      if (picked.status === 'refused') {
        setPhotoFeedback({ kind: 'error', text: picked.message });
        return;
      }
      if (!isBackendEnabled) {
        updateDemo({ profilePhoto: picked.uri });
        setPhotoFeedback({
          kind: 'success',
          text: 'Photo ajoutée à cette démo, sur cet appareil.',
        });
        return;
      }
      await addPhoto.mutateAsync({ uri: picked.uri, mimeType: picked.mimeType });
      setPhotoFeedback({ kind: 'success', text: 'Photo ajoutée.' });
    } catch (error) {
      setPhotoFeedback({
        kind: 'error',
        text:
          error instanceof PhotoUploadError
            ? error.message
            : `${describeError(error).message} Ta photo n’a pas été enregistrée.`,
      });
    }
  };

  const saveCaption = async (path: string, caption: string) => {
    try {
      if (isBackendEnabled) await setCaption.mutateAsync({ path, caption });
      else updateDemo({ profilePhotoCaption: caption });
    } catch (error) {
      throw notSaved(error);
    }
  };

  const makeMain = async (path: string) => {
    setPhotoFeedback(null);
    try {
      await setMain.mutateAsync(path);
      setPhotoFeedback({ kind: 'success', text: 'Photo principale mise à jour.' });
    } catch (error) {
      setPhotoFeedback({
        kind: 'error',
        text: `${describeError(error).message} La photo principale n’a pas changé.`,
      });
    }
  };

  const removeOne = async (path: string) => {
    setPhotoFeedback(null);
    try {
      if (!isBackendEnabled) updateDemo({ profilePhoto: undefined });
      else await removePhoto.mutateAsync(path);
      setPhotoFeedback({ kind: 'success', text: 'Photo supprimée.' });
    } catch (error) {
      setPhotoFeedback({
        kind: 'error',
        text: `${describeError(error).message} La photo n’a pas été supprimée.`,
      });
    }
  };

  const removeLocation = async () => {
    setLocationFeedback(null);
    try {
      if (isBackendEnabled) await deleteLocation.mutateAsync();
      setLocationConsent('unknown');
      setApproximateLocation(undefined);
      setLocationFeedback({ kind: 'success', text: 'Ta position a été supprimée.' });
    } catch (error) {
      setLocationFeedback({
        kind: 'error',
        text: `${describeError(error).message} Ta position n’a pas été supprimée.`,
      });
    }
  };

  const requestNotifications = async () => {
    setNotificationFeedback(null);
    try {
      const result = await requestPushPermissionAndRegister();
      setNotificationFeedback(
        result.status === 'registered'
          ? 'Notifications système activées sur cet appareil.'
          : result.status === 'denied'
            ? 'Notifications refusées. Autorise-les dans les réglages de ton appareil.'
            : 'Les notifications système ne sont pas disponibles ici. Le centre de notifications TÉCAP reste actif.',
      );
    } catch {
      setNotificationFeedback('Les notifications n’ont pas pu être configurées. Réessaie.');
    }
  };

  const logout = async () => {
    setLogoutError(null);
    if (!isBackendEnabled) {
      setAuthenticated(false);
      return;
    }
    try {
      // The session provider signs the UI out when the session ends.
      await signOut();
    } catch (error) {
      setLogoutError(`${describeError(error).message} Tu es toujours connecté·e.`);
    }
  };

  const confirmDelete = async () => {
    if (!isBackendEnabled) {
      clearDrafts();
      resetDemo();
      return;
    }
    try {
      await deleteAccount.mutateAsync();
      clearDrafts();
    } catch (error) {
      throw new Error(
        `${describeError(error).message} La suppression n’a pas abouti : ton compte existe peut-être encore. Réessaie.`,
      );
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps='handled'>
      <View style={styles.header}>
        <View style={styles.brandHeader}>
          <BrandLogo size='small' />
          <Text style={styles.context}>
            {isBackendEnabled ? 'MON PROFIL' : 'MON PROFIL · DÉMO'}
          </Text>
        </View>
      </View>

      {loadingProfile ? <LoadingState label='Chargement de ton profil…' /> : null}
      {profileFailed ? (
        <ErrorState
          error={ownProfile.error}
          title='Profil indisponible'
          onRetry={() => void ownProfile.refetch()}
        />
      ) : null}

      {!loadingProfile && !profileFailed ? (
        <>
          <View style={styles.card} testID='profile-summary'>
            <View style={styles.identity}>
              {mainPhoto?.url ? (
                <Image
                  source={{ uri: mainPhoto.url }}
                  style={styles.avatar}
                  resizeMode='cover'
                  accessibilityLabel='Photo de profil'
                />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitial}>
                    {(values.firstName || '?').slice(0, 1).toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={styles.identityCopy}>
                <Text style={styles.name} numberOfLines={1}>
                  {values.firstName || 'Ton prénom'}
                  {age !== null ? `, ${age}` : ''}
                </Text>
                <Text style={styles.location}>⌖ {values.city || 'Zone à renseigner'}</Text>
                {values.gender && values.seeking ? (
                  <Text style={styles.meta}>
                    {choiceLabel(GENDER_CHOICES, values.gender)} · cherche{' '}
                    {choiceLabel(SEEKING_CHOICES, values.seeking).toLowerCase()}
                  </Text>
                ) : null}
              </View>
            </View>
            {showForm ? (
              <EditProfileForm
                initial={{
                  firstName: values.firstName,
                  bio: values.bio,
                  zoneSlug: PILOT_ZONES.find((zone) => zone.name === values.city)?.slug ?? '',
                  gender: values.gender,
                  seeking: values.seeking,
                  occupation: values.occupation,
                  favoriteOuting: values.favoriteOuting,
                  interests: values.interests,
                  favoritePlaces: values.favoritePlaces,
                }}
                placeNames={placeNames}
                onSave={saveProfile}
                onClose={() => setEditing(false)}
              />
            ) : (
              <>
                <Text style={[styles.bio, !values.bio && styles.bioEmpty]} numberOfLines={4}>
                  {values.bio || 'Ajoute une présentation pour te faire connaître.'}
                </Text>
                <View style={styles.buttons}>
                  <Pressable
                    onPress={() => setEditing(true)}
                    accessibilityRole='button'
                    accessibilityLabel='Modifier mon profil'
                    testID='edit-profile'
                    style={styles.primary}
                  >
                    <Text style={styles.primaryText}>Modifier le profil</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setPreviewOpen(true)}
                    accessibilityRole='button'
                    style={styles.secondary}
                  >
                    <Text style={styles.secondaryText}>Voir mon profil comme les autres</Text>
                  </Pressable>
                </View>
                {age !== null ? (
                  <Text style={styles.readOnly}>
                    Âge : {age} ans · calculé depuis ta date de naissance, que personne ne voit.
                  </Text>
                ) : null}
              </>
            )}
          </View>

          <ProfileSection
            title='Mes photos'
            summary={`${photos.length} photo${photos.length > 1 ? 's' : ''}`}
            defaultOpen
          >
            {isBackendEnabled && gallery.isLoading ? (
              <LoadingState label='Chargement des photos…' />
            ) : isBackendEnabled && gallery.isError && !gallery.data ? (
              <ErrorState
                error={gallery.error}
                title='Photos indisponibles'
                onRetry={() => void gallery.refetch()}
              />
            ) : (
              <>
                <PhotoManager
                  photos={photos}
                  maxPhotos={isBackendEnabled ? MAX_GALLERY_PHOTOS : 1}
                  busy={photoBusy}
                  feedback={photoFeedback}
                  onAdd={() => void addNewPhoto()}
                  onMakeMain={(path) => void makeMain(path)}
                  onRemove={(path) => void removeOne(path)}
                />
                <PhotoCaptions
                  photos={photos.map((photo) => ({
                    path: photo.path,
                    url: photo.url,
                    caption: photo.caption ?? '',
                  }))}
                  onSave={saveCaption}
                />
              </>
            )}
          </ProfileSection>

          <ProfileSection title='Mon TÉCAP' summary='Lieux, passages et idées pour toi'>
            <MyTecapRecap
              city={values.city}
              favoriteOuting={values.favoriteOuting}
              favoritePlaces={values.favoritePlaces}
            />
          </ProfileSection>

          <ProfileSection
            title='Visibilité et confidentialité'
            summary={values.visible ? 'Visible dans Découvrir' : 'Masqué de Découvrir'}
          >
            <ToggleRow
              label='Apparaître dans Découvrir'
              hint={
                values.visible
                  ? 'Ton profil peut être proposé aux personnes compatibles de ta zone.'
                  : 'Ton profil est masqué de Découvrir. Tes matchs te voient toujours.'
              }
              value={values.visible}
              disabled={updateProfile.isPending}
              onChange={() => void changeVisibility()}
              testID='visibility-toggle'
            />
            {visibilityError ? (
              <Text style={styles.error} accessibilityRole='alert'>
                {visibilityError}
              </Text>
            ) : null}
            <View style={styles.divider} />
            <Text style={styles.rowTitle}>Position approximative</Text>
            <Text style={styles.rowHint}>
              {locationConsent === 'granted'
                ? 'Partagée à environ 1 km près, supprimée automatiquement après 24 h. Jamais visible des autres.'
                : 'Aucune position partagée. Rien n’est utilisé sans ton accord.'}
            </Text>
            {locationConsent === 'granted' ? (
              <Pressable
                onPress={() => void removeLocation()}
                disabled={deleteLocation.isPending}
                accessibilityRole='button'
                style={styles.outline}
              >
                <Text style={styles.outlineText}>
                  {deleteLocation.isPending ? 'Suppression…' : 'Supprimer ma position'}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => goToOutings(navigation, 'Map')}
                accessibilityRole='button'
                style={styles.outline}
              >
                <Text style={styles.outlineText}>Choisir de partager sur la carte</Text>
              </Pressable>
            )}
            {locationFeedback ? (
              <Text
                style={[styles.feedback, locationFeedback.kind === 'error' && styles.error]}
                accessibilityLiveRegion='polite'
              >
                {locationFeedback.text}
              </Text>
            ) : null}
            <View style={styles.divider} />
            <BlockedPeople />
          </ProfileSection>

          <ProfileSection title='Notifications' summary='Rappel du soir, toutes tes notifications'>
            <ReminderSettings />
            <View style={styles.divider} />
            <Pressable
              onPress={() => navigation.navigate('Notifications')}
              accessibilityRole='button'
              style={styles.linkRow}
            >
              <Text style={styles.rowTitle}>Voir toutes les notifications</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
            <Pressable
              onPress={() => void requestNotifications()}
              accessibilityRole='button'
              style={styles.linkRow}
            >
              <Text style={styles.rowTitle}>Notifications système de cet appareil</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
            {notificationFeedback ? (
              <Text style={styles.feedback} accessibilityLiveRegion='polite'>
                {notificationFeedback}
              </Text>
            ) : null}
          </ProfileSection>

          <View style={styles.card}>
            <Pressable
              onPress={() => goToOutings(navigation, 'EveningStatus')}
              accessibilityRole='button'
              style={[styles.linkRow, styles.inset]}
            >
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Mon statut du soir</Text>
                <Text style={styles.rowHint}>
                  {outing
                    ? `${outing.activityType}${outing.venue ? ` · ${outing.venue}` : ''}`
                    : 'Créer ou gérer une intention de sortie'}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
            {partnerVenue.data ? (
              <>
                <View style={styles.rule} />
                <Pressable
                  onPress={() => navigation.navigate('ProHome')}
                  accessibilityRole='button'
                  testID='open-pro'
                  style={[styles.linkRow, styles.inset]}
                >
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowTitle}>TÉCAP PRO</Text>
                    <Text style={styles.rowHint}>{partnerVenue.data.name} · espace partenaire</Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              </>
            ) : null}
            <View style={styles.rule} />
            <Pressable
              onPress={() => navigation.navigate('Safety')}
              accessibilityRole='button'
              style={[styles.linkRow, styles.inset]}
            >
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Sécurité TÉCAP</Text>
                <Text style={styles.rowHint}>Conseils, blocage et signalement</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          </View>

          {__DEV__ && (
            <View style={styles.demoCard}>
              <Text style={styles.demoTitle}>Démo notifications (développement)</Text>
              <View style={styles.demoActions}>
                {(['match', 'message', 'catch', 'system'] as const).map((scenario) => (
                  <Pressable
                    key={scenario}
                    onPress={() => void triggerDemoNotification(scenario)}
                    accessibilityRole='button'
                    style={styles.demoButton}
                  >
                    <Text style={styles.demoButtonText}>{scenario}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          <View style={styles.account}>
            <Pressable
              onPress={() => void logout()}
              accessibilityRole='button'
              style={styles.outline}
            >
              <Text style={styles.outlineText}>Se déconnecter</Text>
            </Pressable>
            {logoutError ? (
              <Text style={styles.error} accessibilityRole='alert'>
                {logoutError}
              </Text>
            ) : null}
            <Pressable
              onPress={() => setDeleteOpen(true)}
              accessibilityRole='button'
              style={styles.dangerButton}
            >
              <Text style={styles.dangerText}>Supprimer mon compte</Text>
            </Pressable>
          </View>
        </>
      ) : null}

      <PublicPreview
        visible={previewOpen}
        onClose={() => setPreviewOpen(false)}
        name={values.firstName}
        age={age}
        city={values.city}
        bio={values.bio}
        occupation={values.occupation}
        favoriteOuting={values.favoriteOuting}
        interests={values.interests}
        favoritePlaces={values.favoritePlaces}
        photos={storyPhotos(
          mainPhoto?.url,
          photos.flatMap((photo) =>
            photo.url ? [{ url: photo.url, caption: photo.caption ?? '' }] : [],
          ),
        )}
        status={
          outing && outing.expiresAt > Date.now()
            ? `${outing.activityType}${outing.venue ? ` · ${outing.venue}` : ''}`
            : undefined
        }
        hidden={!values.visible}
      />
      <DeleteAccountSheet
        visible={deleteOpen}
        demo={!isBackendEnabled}
        onClose={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingTop: 28,
    paddingBottom: 112,
    gap: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandHeader: { alignItems: 'center', gap: 2 },
  context: { color: colors.pinkLight, fontSize: 11, letterSpacing: 0.8, fontWeight: '700' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 76, height: 76, borderRadius: 38, borderColor: colors.pink, borderWidth: 2 },
  avatarFallback: {
    backgroundColor: colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: colors.text, fontSize: 30, fontWeight: '900' },
  identityCopy: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 22, fontWeight: '900' },
  location: { color: colors.mutedStrong, fontSize: 14 },
  meta: { color: colors.muted, fontSize: 13 },
  bio: { color: colors.mutedStrong, fontSize: 15, lineHeight: 22 },
  bioEmpty: { color: colors.muted },
  buttons: { gap: 8, marginTop: 2 },
  primary: {
    minHeight: 50,
    borderRadius: radius.pill,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.text, fontWeight: '900', fontSize: 15 },
  secondary: {
    minHeight: 46,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  card: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 16,
    gap: 14,
  },
  inset: { paddingHorizontal: 0 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  readOnly: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
  rowCopy: { flex: 1 },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  rowHint: { color: colors.mutedStrong, fontSize: 13, lineHeight: 19, marginTop: 3 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: 10 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    gap: 8,
  },
  chevron: { color: colors.mutedStrong, fontSize: 24 },
  outline: {
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 6,
  },
  outlineText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  feedback: { color: colors.green, fontSize: 13, lineHeight: 19 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  account: { gap: 8, marginTop: 4 },
  dangerButton: {
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { color: colors.danger, fontWeight: '800', fontSize: 15 },
  demoCard: { backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, gap: 8 },
  demoTitle: { color: colors.mutedStrong, fontSize: 12, fontWeight: '700' },
  demoActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  demoButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  demoButtonText: { color: colors.mutedStrong, fontSize: 13 },
});
