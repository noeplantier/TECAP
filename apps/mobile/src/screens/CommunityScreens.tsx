import { PrimaryButton, SecondaryButton } from '../components/ui';
import { Tappable } from '../components/ui/Tappable';
import { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { demoPhotos, demoProfiles } from '../lib/demo';
import {
  useDiscoverProfiles,
  useJoinWaitlist,
  useLaunchAreas,
  useOwnStatus,
  usePointsOfInterest,
  usePublishedVenues,
  useVenueSheet,
  useWaitlistStatus,
} from '../hooks';
import { ErrorState } from '../components/StateViews';
import { ScreenHeader } from '../components/ui';
import { HoloCard } from '../components/venue/HoloCard';
import { holoVenue } from '../components/venue/holoData';
import { PartnerVenueSection } from '../components/venue/PartnerVenueSection';
import { nextNightLabel } from '../components/venue/PartnerShowcase';
import { venuesInRange } from '../lib/agenda';
import { distanceKm, distanceLabel } from '../lib/distance';
import { useNearby } from '../state/useNearby';
import { categoryLabel } from '../lib/pro';
import { venuePhotoUrl } from '../services';
import { describeError, type ZoneWaitlistStatus } from '../services';
import { DEFAULT_ZONE, pilotZoneNames, PILOT_ZONES, type PilotZone } from '../lib/zones';
import { isBackendEnabled } from '../lib/runtime';
import { goToProfile, goToOutings } from '../navigation/routes';
import { useAppStore } from '../state/useAppStore';
import { colors, glow, radius, spacing } from '../theme';

type Navigation = {
  navigate: (screen: string, params?: unknown) => void;
  goBack?: () => void;
};
type VenueRoute = { params?: { venue?: string; venueId?: string; count?: number; kind?: string } };

function toCitySlug(name: string) {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'saint-brieuc'
  );
}

export function VenueDetailScreen({
  navigation,
  route,
}: {
  navigation: Navigation;
  route?: VenueRoute;
}) {
  const city = useAppStore((state) => state.city);
  const launchAreasQuery = useLaunchAreas();
  const activeArea =
    launchAreasQuery.data?.find((area) => area.name === city) ?? launchAreasQuery.data?.[0];
  const citySlug = activeArea?.slug ?? toCitySlug(city);
  const poisQuery = usePointsOfInterest(citySlug);
  const publishedVenues = usePublishedVenues(citySlug);
  const remoteProfiles = useDiscoverProfiles();
  const remoteStatus = useOwnStatus();
  const outingStatus = useAppStore((state) => state.outingStatus);

  const venue = route?.params?.venue ?? (isBackendEnabled ? 'Lieu du soir' : 'Place du Chai');
  const matchingPoi = useMemo(
    () =>
      (poisQuery.data ?? []).find(
        (poi) => poi.name.trim().toLowerCase() === venue.trim().toLowerCase(),
      ),
    [poisQuery.data, venue],
  );
  // A partner venue is found by id (map, agenda) or, from the older name-only links, by name.
  const partnerId =
    route?.params?.venueId ??
    (publishedVenues.data ?? []).find(
      (item) => item.name.trim().toLowerCase() === venue.trim().toLowerCase(),
    )?.id;
  const sheetQuery = useVenueSheet(partnerId);
  const sheet = sheetQuery.data ?? null;
  const people = useMemo(() => {
    const source = isBackendEnabled ? (remoteProfiles.data ?? []) : demoProfiles;
    // Only people who shared this very place: never a stand-in list.
    return source.filter(
      (person) =>
        person.status &&
        person.venue &&
        person.venue.trim().toLowerCase() === venue.trim().toLowerCase(),
    );
  }, [remoteProfiles.data, venue]);

  const myVenue = isBackendEnabled ? remoteStatus.data?.venue : outingStatus?.venue;
  const myExpiry = isBackendEnabled
    ? remoteStatus.data
      ? Date.parse(remoteStatus.data.expires_at)
      : 0
    : (outingStatus?.expiresAt ?? 0);
  const alreadyThere =
    Boolean(myVenue) &&
    myExpiry > Date.now() &&
    myVenue!.trim().toLowerCase() === venue.trim().toLowerCase();
  const poiMedia = matchingPoi as
    (typeof matchingPoi & { photo_url?: string | null; image_url?: string | null }) | undefined;
  // Backend mode shows the venue's own photo, or a neutral card: never a stock photo that would
  // pass for the real place.
  const heroPhoto = isBackendEnabled
    ? ((sheet?.venue.photo_paths[0] ? venuePhotoUrl(sheet.venue.photo_paths[0]) : undefined) ??
      poiMedia?.photo_url ??
      poiMedia?.image_url ??
      undefined)
    : demoPhotos.night;
  const position = useNearby((state) => state.position);
  const partnerDistance =
    position && sheet && sheet.venue.latitude !== null && sheet.venue.longitude !== null
      ? distanceLabel(
          distanceKm(position, {
            latitude: Number(sheet.venue.latitude),
            longitude: Number(sheet.venue.longitude),
          }),
        )
      : undefined;
  const count = route?.params?.count ?? matchingPoi?.participant_count ?? people.length;
  const type =
    categoryLabel(sheet?.venue.category) ??
    route?.params?.kind ??
    matchingPoi?.subtitle ??
    'Lieu partagé';

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <ScreenHeader
        kicker={isBackendEnabled ? 'FICHE LIEU' : 'FICHE LIEU · DÉMO'}
        title=''
        onBack={() => (navigation.goBack ? navigation.goBack() : goToOutings(navigation))}
      />
      {/* A partner gets its golden card; any other place keeps the plain banner. */}
      {sheet ? (
        <HoloCard
          venue={holoVenue(sheet.venue)}
          offers={sheet.offers.length}
          highlight={
            sheet.events[0]
              ? nextNightLabel(sheet.events[0], venuesInRange(sheet.events, 'today').size > 0)
              : undefined
          }
          distance={partnerDistance}
          testID='venue-holo'
        />
      ) : (
        <View style={styles.venueHero}>
          {heroPhoto ? (
            <Image
              source={{ uri: heroPhoto }}
              style={StyleSheet.absoluteFillObject}
              testID='venue-hero-photo'
            />
          ) : null}
          <View style={styles.venueShade} />
          <Text style={styles.heroEyebrow}>
            ✦ {city.toLocaleUpperCase('fr-FR')} · {type.toLocaleUpperCase('fr-FR')}
          </Text>
          <Text style={styles.heroTitle}>{venue}</Text>
          <Text style={styles.heroMeta}>⌖ {city}</Text>
        </View>
      )}
      {/* A partner page is about the venue: "0 person there" is left out. */}
      {!sheet || count > 0 ? (
        <View style={styles.attendanceCard}>
          <Text style={styles.attendanceNumber}>{count}</Text>
          <View style={styles.grow}>
            <Text style={styles.name}>
              personne{count > 1 ? 's' : ''} y {count > 1 ? 'sont' : 'est'}
            </Text>
            <Text style={styles.copy}>Statuts partagés volontairement ce soir</Text>
          </View>
          <Text style={styles.liveDot}>● CE SOIR</Text>
        </View>
      ) : null}
      {sheet ? (
        <PartnerVenueSection sheet={sheet} />
      ) : (
        <>
          {partnerId && sheetQuery.isError ? (
            <ErrorState
              error={sheetQuery.error}
              title='Fiche indisponible'
              onRetry={() => void sheetQuery.refetch()}
            />
          ) : null}
          <View style={styles.detailsCard}>
            <Text style={styles.section}>À propos</Text>
            <Text style={styles.copy}>
              {matchingPoi?.description ??
                `Lieu partagé par des membres dans ${city}. Aucune position GPS automatique.`}
            </Text>
            {matchingPoi?.starts_at && <Text style={styles.copy}>◷ {matchingPoi.starts_at}</Text>}
          </View>
        </>
      )}
      <View style={styles.sectionRow}>
        <Text style={styles.section}>Qui est de sortie ?</Text>
        <Text style={styles.caption}>Aperçu public · 18+</Text>
      </View>
      {people.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.peopleRow}
        >
          {people.map((person) => (
            <Tappable
              key={person.id}
              onPress={() => goToProfile(navigation, person.id)}
              style={styles.personCard}
            >
              <Image source={{ uri: person.photo }} style={styles.personPhoto} />
              <Text style={styles.personName}>
                {person.name}, {person.age}
              </Text>
              <Text style={styles.personStatus} numberOfLines={1}>
                ● {person.status ?? venue}
              </Text>
            </Tappable>
          ))}
        </ScrollView>
      ) : (
        <View style={styles.detailsCard}>
          <Text style={styles.copy}>
            Aucun profil public n’a encore partagé ce lieu pour ce soir.
          </Text>
        </View>
      )}
      <PrimaryButton
        label={
          alreadyThere
            ? 'Tu y es déjà · modifier mon statut'
            : sheet
              ? 'Je sors ici · publier mon statut'
              : 'J’y vais · publier mon statut'
        }
        onPress={() => navigation.navigate('EveningStatus', { venue })}
      />
      <SecondaryButton
        label='Retour à Qui sort ce soir ?'
        onPress={() => goToOutings(navigation)}
      />
    </ScrollView>
  );
}

/** Demo mode only: sample counters per zone, clearly labelled. */
function demoWaitlist(zone: PilotZone): ZoneWaitlistStatus {
  return {
    citySlug: zone.slug,
    cityName: zone.name,
    count: zone.slug === 'saint-brieuc' ? 512 : 374,
    threshold: 500,
    cityOpen: zone.slug === 'saint-brieuc',
  };
}

export function ZoneWaitlistScreen({ navigation }: { navigation: Navigation }) {
  const [zone, setZone] = useState<PilotZone>(DEFAULT_ZONE);
  const [firstName, setFirstName] = useState('');
  const [age, setAge] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [joined, setJoined] = useState(false);
  const [demoExtra, setDemoExtra] = useState(0);
  const status = useWaitlistStatus(zone.slug);
  const joinWaitlist = useJoinWaitlist();
  // Backend mode only ever shows server numbers; the sample counters belong to the demo.
  const current: ZoneWaitlistStatus | undefined = isBackendEnabled
    ? status.data
    : demoWaitlist(zone);
  const count = (current?.count ?? 0) + (isBackendEnabled ? 0 : demoExtra);
  const threshold = current?.threshold ?? 500;
  const open = current?.cityOpen ?? false;
  const progress = Math.min(1, count / threshold);
  const zoneName = zone.name;
  const chooseZone = (next: PilotZone) => {
    setZone(next);
    setJoined(false);
    setDemoExtra(0);
  };
  const submit = async () => {
    if (!firstName.trim() || !email.includes('@') || !(Number(age) >= 18) || !consent) {
      Alert.alert(
        'Presque prêt·e',
        'Renseigne ton prénom, un email valide, confirme tes 18 ans et accepte le contact pour la préinscription.',
      );
      return;
    }
    try {
      if (isBackendEnabled) {
        await joinWaitlist.mutateAsync({
          citySlug: zone.slug,
          firstName: firstName.trim(),
          age: Number(age),
          email: email.trim(),
        });
      } else setDemoExtra((value) => value + 1);
      setJoined(true);
    } catch (error) {
      Alert.alert('Inscription impossible', describeError(error).message);
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Header eyebrow={`VILLES PILOTES · ${pilotZoneNames().toLocaleUpperCase('fr-FR')}`} />
      <View style={styles.zoneChips}>
        {PILOT_ZONES.map((item) => (
          <Pressable
            key={item.slug}
            onPress={() => chooseZone(item)}
            accessibilityRole='radio'
            accessibilityState={{ selected: item.slug === zone.slug }}
            style={[styles.zoneChip, item.slug === zone.slug && styles.zoneChipOn]}
          >
            <Text style={[styles.zoneChipText, item.slug === zone.slug && styles.zoneChipTextOn]}>
              {item.name}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.waitlistHero}>
        <View style={styles.waitlistGlow} />
        <Text style={styles.waitlistEyebrow}>
          {open ? 'VILLE OUVERTE' : 'LA PROCHAINE VILLE À ALLUMER'}
        </Text>
        <Text style={styles.waitlistTitle}>
          {zoneName}
          {`\n`}va se capter.
        </Text>
        <Text style={styles.waitlistSlogan}>Tes où ? On se capte.</Text>
        <Text style={styles.copy}>Rencontres, sorties et soirées, au rythme de ta ville.</Text>
      </View>
      {isBackendEnabled && status.isError && !status.data ? (
        <ErrorState
          error={status.error}
          title='Compteur indisponible'
          onRetry={() => void status.refetch()}
        />
      ) : null}
      <View style={styles.counterCard}>
        <View style={styles.counterTop}>
          <View>
            <Text style={styles.counterLabel}>
              {open
                ? `${zoneName.toLocaleUpperCase('fr-FR')} EST OUVERTE`
                : `DÉBLOQUE TÉCAP À ${zoneName.toLocaleUpperCase('fr-FR')}`}
            </Text>
            <Text style={styles.counterValue}>
              {count.toLocaleString('fr-FR')}{' '}
              <Text style={styles.counterUnit}>/ {threshold.toLocaleString('fr-FR')}</Text>
            </Text>
          </View>
          <Text style={styles.counterIcon}>{open ? '✓' : '✦'}</Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.max(2, progress * 100)}%` }]} />
        </View>
        <Text style={styles.progressText}>
          {open
            ? 'La ville est débloquée. À très vite !'
            : `${Math.max(0, threshold - count)} préinscriptions avant le lancement`}
        </Text>
      </View>
      {joined ? (
        <View style={styles.successCard}>
          <Text style={styles.successIcon}>✦</Text>
          <Text style={styles.section}>Tu es sur la liste !</Text>
          <Text style={styles.copy}>
            On te prévient dès que {zoneName} s’allume. Ta préinscription est bien enregistrée.
          </Text>
          <Text style={styles.waitlistNumber}>
            {zoneName.toLocaleUpperCase('fr-FR')} · #{String(count).padStart(4, '0')}
          </Text>
        </View>
      ) : (
        <View style={styles.formCard}>
          <Text style={styles.section}>Réserve ta place à {zoneName}</Text>
          <TextInput
            value={firstName}
            onChangeText={setFirstName}
            placeholder='Ton prénom'
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel='Ton prénom'
          />
          <View style={styles.inputRow}>
            <TextInput
              value={age}
              onChangeText={setAge}
              keyboardType='number-pad'
              placeholder='Âge'
              placeholderTextColor={colors.muted}
              style={[styles.input, styles.ageInput]}
              accessibilityLabel='Ton âge'
            />
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize='none'
              keyboardType='email-address'
              placeholder='ton@email.fr'
              placeholderTextColor={colors.muted}
              style={[styles.input, styles.emailInput]}
              accessibilityLabel='Ton email'
            />
          </View>
          <Pressable
            onPress={() => setConsent((value) => !value)}
            style={styles.consentRow}
            accessibilityRole='checkbox'
            accessibilityState={{ checked: consent }}
          >
            <View style={[styles.checkbox, consent && styles.checkboxOn]}>
              {consent && <Text style={styles.checkboxText}>✓</Text>}
            </View>
            <Text style={styles.consentText}>
              J’ai 18 ans ou plus et j’accepte d’être contacté·e pour le lancement de TÉCAP à{' '}
              {zoneName}.
            </Text>
          </Pressable>
          <Pressable
            onPress={() => void submit()}
            disabled={joinWaitlist.isPending}
            style={[styles.primaryButton, glow.pink, joinWaitlist.isPending && { opacity: 0.6 }]}
          >
            <Text style={styles.primaryButtonText}>
              {joinWaitlist.isPending ? 'Envoi…' : 'Je rejoins la liste ↗'}
            </Text>
          </Pressable>
          <Text style={styles.finePrint}>
            Email utilisé uniquement pour la préinscription. Aucun GPS et aucun historique de
            position.
          </Text>
        </View>
      )}
      {!isBackendEnabled && (
        <Text style={styles.demoNotice}>
          Aperçu démo · les compteurs sont des exemples ; le vrai compteur apparaît quand le serveur
          est activé.
        </Text>
      )}
      <Pressable onPress={() => navigation.goBack?.()} style={styles.textButton}>
        <Text style={styles.textButtonLabel}>Retour à la connexion</Text>
      </Pressable>
    </ScrollView>
  );
}

function Header({ eyebrow }: { eyebrow: string }) {
  return (
    <View style={styles.header}>
      <BrandLogo size='small' />
      <Text style={styles.headerEyebrow}>{eyebrow}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  zoneChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  zoneChip: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  zoneChipOn: { backgroundColor: colors.pinkAction, borderColor: colors.pink },
  zoneChipText: { color: colors.mutedStrong, fontWeight: '700', fontSize: 15 },
  zoneChipTextOn: { color: colors.text },
  page: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingTop: 27,
    paddingBottom: 112,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  headerEyebrow: { color: colors.gold, fontSize: 11, letterSpacing: 1.1, fontWeight: '700' },
  section: { color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: 11 },
  grow: { flex: 1 },
  name: { color: colors.text, fontSize: 12, fontWeight: '700' },
  copy: { color: colors.mutedStrong, fontSize: 12, lineHeight: 17, marginTop: 4 },
  caption: { color: colors.muted, fontSize: 11, marginTop: 4 },
  venueHero: {
    height: 205,
    overflow: 'hidden',
    borderRadius: radius.lg,
    padding: 17,
    justifyContent: 'flex-end',
    marginBottom: 12,
    borderColor: colors.gold,
    borderWidth: 1,
  },
  venueShade: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.scrim },
  heroEyebrow: { color: colors.gold, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  heroTitle: { color: colors.text, fontSize: 28, fontWeight: '700', marginTop: 7 },
  heroMeta: { color: colors.mutedStrong, fontSize: 12, marginTop: 4 },
  attendanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.pinkWash,
    borderColor: colors.pink,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 11,
  },
  attendanceNumber: { color: colors.pinkLight, fontSize: 29, fontWeight: '700' },
  liveDot: { color: colors.green, fontSize: 11, fontWeight: '700' },
  detailsCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 17,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  peopleRow: { gap: 10, paddingBottom: 4 },
  personCard: {
    minHeight: 44,
    justifyContent: 'center',
    width: 125,
    marginRight: 2,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    paddingBottom: 9,
  },
  personPhoto: { width: 125, height: 130 },
  personName: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 7,
    marginHorizontal: 8,
  },
  personStatus: { color: colors.pinkLight, fontSize: 11, marginTop: 3, marginHorizontal: 8 },
  primaryButton: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: colors.pinkAction,
    padding: 15,
    borderRadius: radius.pill,
    alignItems: 'center',
    marginTop: 14,
  },
  primaryButtonText: { color: colors.onAccent, fontSize: 12, fontWeight: '700' },
  textButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 13,
    marginTop: 4,
  },
  textButtonLabel: { color: colors.mutedStrong, fontSize: 12, fontWeight: '700' },
  formCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 13,
    marginBottom: 12,
    marginTop: 13,
  },
  input: {
    backgroundColor: colors.canvas,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 12,
  },
  waitlistHero: {
    minHeight: 220,
    borderColor: colors.pink,
    borderWidth: 1,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceStrong,
    padding: 20,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  waitlistGlow: {
    position: 'absolute',
    width: 190,
    height: 190,
    right: -60,
    top: -60,
    borderRadius: 100,
    backgroundColor: colors.magentaDeep,
    opacity: 0.45,
  },
  waitlistEyebrow: { color: colors.gold, fontSize: 12, fontWeight: '700', letterSpacing: 1.3 },
  waitlistTitle: {
    color: colors.text,
    fontSize: 37,
    lineHeight: 40,
    fontWeight: '700',
    marginTop: 11,
  },
  waitlistSlogan: { color: colors.pinkLight, fontSize: 15, fontWeight: '700', marginTop: 10 },
  counterCard: {
    backgroundColor: colors.surface,
    borderColor: colors.goldSoft,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 15,
    marginTop: 13,
  },
  counterTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  counterLabel: { color: colors.gold, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 },
  counterValue: { color: colors.text, fontSize: 25, fontWeight: '700', marginTop: 3 },
  counterUnit: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  counterIcon: { color: colors.gold, fontSize: 26 },
  progressTrack: {
    height: 9,
    backgroundColor: colors.canvas,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginTop: 12,
  },
  progressFill: { height: '100%', backgroundColor: colors.pink, borderRadius: radius.pill },
  progressText: { color: colors.mutedStrong, fontSize: 12, marginTop: 8 },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  ageInput: { width: 76 },
  emailInput: { flex: 1 },
  consentRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginTop: 12,
  },
  checkbox: {
    width: 19,
    height: 19,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.pink, borderColor: colors.pink },
  checkboxText: { color: colors.canvas, fontSize: 12, fontWeight: '700' },
  consentText: { flex: 1, color: colors.mutedStrong, fontSize: 12, lineHeight: 17 },
  finePrint: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 11,
  },
  successCard: {
    backgroundColor: colors.surface,
    borderColor: colors.gold,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 18,
    alignItems: 'center',
    marginTop: 14,
  },
  successIcon: { color: colors.gold, fontSize: 27, marginBottom: 8 },
  waitlistNumber: {
    color: colors.gold,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: 14,
  },
  demoNotice: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: 10 },
});
