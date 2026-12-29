import { useMemo, useState } from 'react';
import { Tappable } from '../components/ui/Tappable';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { demoPhotos, demoProfiles, demoVenues } from '../lib/demo';
import { applyAgendaFilter, NO_FILTER } from '../lib/agenda';
import { SAINT_BRIEUC_CENTER } from '../lib/mapData';
import { formatClockText } from '../lib/pro';
import { MapCanvas } from '../components/MapCanvas';
import {
  useAgenda,
  useDiscoverProfiles,
  useEvents,
  useMapPois,
  useLaunchAreas,
  useOwnStatus,
  useRemoveStatus,
} from '../hooks';
import { clockTime, statusTypeLabel } from '../lib/outings';
import { DEFAULT_ZONE } from '../lib/zones';
import {
  Card,
  ErrorState,
  GlowBorder,
  LoadingSkeleton,
  SecondaryButton,
  SectionTitle,
} from '../components/ui';
import { describeError } from '../services';
import { isBackendEnabled } from '../lib/runtime';
import { goToProfile, navigateToTab, TAB_ROUTES } from '../navigation/routes';
import { useAppStore } from '../state/useAppStore';
import { colors, radius, spacing, typography } from '../theme';
import { BrandLogo } from '../components/BrandLogo';
import { NeonIcon } from '../components/NeonIcon';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type VenueItem = { name: string; count: number; type: string; emoji: string };

/** How many people the outings list shows before it is opened in full. */
const FIRST_SHOWN = 6;

function toCitySlug(name: string) {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || DEFAULT_ZONE.slug
  );
}

export function EventsHubScreen({ navigation }: { navigation: Navigation }) {
  const isFocused = useIsFocused();
  const city = useAppStore((state) => state.city);
  const outingStatus = useAppStore((state) => state.outingStatus);
  const removeOutingStatus = useAppStore((state) => state.removeOutingStatus);
  const removeRemote = useRemoveStatus();
  const [removing, setRemoving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [showEveryone, setShowEveryone] = useState(false);
  const blocked = useAppStore((state) => state.blockedProfileIds);
  const remoteStatus = useOwnStatus();
  const remoteProfiles = useDiscoverProfiles();
  const remoteEvents = useEvents();
  const launchAreasQuery = useLaunchAreas();
  const activeArea =
    launchAreasQuery.data?.find((area) => area.name === city) ?? launchAreasQuery.data?.[0];
  const citySlug = activeArea?.slug ?? toCitySlug(city);
  // The same points as the full map, partner venues included.
  const { pois } = useMapPois(city);
  const agenda = useAgenda(citySlug);
  const tonight = useMemo(
    () => applyAgendaFilter(agenda.data ?? [], { ...NO_FILTER, range: 'today' }),
    [agenda.data],
  );
  const mapRegion = useMemo(
    () =>
      activeArea
        ? {
            latitude: Number(activeArea.center_lat),
            longitude: Number(activeArea.center_lng),
            latitudeDelta: 0.12,
            longitudeDelta: 0.12,
          }
        : { ...SAINT_BRIEUC_CENTER, latitudeDelta: 0.12, longitudeDelta: 0.12 },
    [activeArea],
  );

  const statusExpiry = isBackendEnabled
    ? remoteStatus.data
      ? Date.parse(remoteStatus.data.expires_at)
      : null
    : (outingStatus?.expiresAt ?? null);
  const displayStatus = statusExpiry !== null && statusExpiry > Date.now() ? statusExpiry : null;
  const displayStatusLabel = isBackendEnabled
    ? remoteStatus.data
      ? statusTypeLabel(remoteStatus.data.status_type)
      : undefined
    : outingStatus?.activityType;
  const displayVenue = isBackendEnabled ? remoteStatus.data?.venue : outingStatus?.venue;
  const removeStatus = async () => {
    if (removing) return;
    setRemoving(true);
    setStatusError(null);
    try {
      if (isBackendEnabled) await removeRemote.mutateAsync();
      else removeOutingStatus();
    } catch (error) {
      setStatusError(`${describeError(error).message} Ton statut est toujours visible.`);
    } finally {
      setRemoving(false);
    }
  };
  const peopleOutTonight = (isBackendEnabled ? (remoteProfiles.data ?? []) : demoProfiles).filter(
    (profile) => Boolean(profile.status) && !blocked.includes(profile.id),
  );
  const venueCounts = peopleOutTonight.reduce<Map<string, number>>((counts, profile) => {
    if (profile.venue) counts.set(profile.venue, (counts.get(profile.venue) ?? 0) + 1);
    return counts;
  }, new Map<string, number>());
  const venues: VenueItem[] = isBackendEnabled
    ? Array.from(venueCounts.entries()).map(([name, count]) => ({
        name,
        count,
        type: 'membres présents',
        emoji: '✦',
      }))
    : demoVenues;
  // Only TÉCAP's own events (no venue) are announced as such; partners have their section.
  const event = (remoteEvents.data ?? []).find(
    (item) => !item.venue_id && Date.parse(item.ends_at) > Date.now(),
  );
  const mapCard = (
    <Card tone='pink' style={styles.mapCard}>
      <View style={styles.mapCardHeader}>
        <View style={styles.mapHeadCopy}>
          <View style={styles.mapLabelRow}>
            <NeonIcon name='location-outline' size={14} tone='pink' />
            <Text style={styles.mapLabel}>
              {isBackendEnabled ? 'CARTE' : 'DÉMO'} · {city.toLocaleUpperCase('fr-FR')}
            </Text>
          </View>
          <Text style={styles.mapTitle}>La carte du soir</Text>
          <Text style={styles.mapSubtitle}>
            {peopleOutTonight.length} plan{peopleOutTonight.length === 1 ? '' : 's'} partagé
            {peopleOutTonight.length === 1 ? '' : 's'} volontairement
          </Text>
        </View>
        <SecondaryButton
          tone='pink'
          label='Ouvrir'
          accessibilityLabel='Ouvrir la carte'
          onPress={() => navigation.navigate('Map')}
        />
      </View>
      {isFocused ? (
        <MapCanvas
          height={246}
          initialRegion={mapRegion}
          markers={pois}
          onMarkerPress={() => navigation.navigate('Map')}
        />
      ) : (
        <View style={styles.mapPlaceholder} />
      )}
      <View style={styles.mapFooter}>
        <NeonIcon name='shield-checkmark-outline' size={13} tone='none' color={colors.muted} />
        <Text style={styles.mapFooterText}>
          Lieux partagés par choix · jamais de GPS automatique
        </Text>
      </View>
    </Card>
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <View>
          <BrandLogo size='medium' />
          <Text style={styles.location}>
            ⌖ {city} · ce soir{isBackendEnabled ? '' : ' · mode démo'}
          </Text>
        </View>
        <Pressable
          onPress={() => navigateToTab(navigation, TAB_ROUTES.profile, 'Safety')}
          accessibilityRole='button'
          accessibilityLabel='Sécurité et confidentialité'
          style={styles.shield}
        >
          <NeonIcon name='shield-checkmark-outline' size={22} tone='gold' />
        </Pressable>
      </View>
      <Text style={styles.title}>Ce soir</Text>
      <Text style={styles.subtitle}>
        Partage ton plan, puis découvre les membres qui sortent dans {city}.
      </Text>
      <GlowBorder tone='pink' strength='active' style={styles.ctaFrame}>
        <Pressable
          onPress={() => navigation.navigate('EveningStatus')}
          style={({ pressed }) => [styles.statusCta, pressed && styles.pressed]}
          accessibilityRole='button'
          accessibilityLabel={
            displayStatus
              ? 'T’as quoi de prévu ce soir ? Modifier mon plan'
              : 'T’as quoi de prévu ce soir ?'
          }
          testID='evening-cta'
        >
          <View style={styles.statusCtaCopy}>
            <Text style={styles.statusCtaTitle}>T’as quoi de prévu ce soir ?</Text>
            <Text style={styles.statusCtaSub}>
              {displayStatus
                ? 'Modifier mon plan'
                : 'Partage ton plan en quelques secondes · tu gardes le contrôle'}
            </Text>
          </View>
          <Text style={styles.statusCtaArrow}>›</Text>
        </Pressable>
      </GlowBorder>
      {displayStatus ? (
        <Card tone='pink' highlighted testID='my-status'>
          <Text style={styles.myStatusTitle}>● Ton statut est visible</Text>
          <Text style={styles.myStatusBody}>
            {displayStatusLabel} · {displayVenue ?? 'sans lieu'} · jusqu’à{' '}
            {clockTime(displayStatus)}
          </Text>
          <View style={styles.statusActions}>
            <SecondaryButton
              label='Modifier'
              accessibilityLabel='Modifier mon statut'
              onPress={() => navigation.navigate('EveningStatus')}
              style={styles.half}
            />
            <SecondaryButton
              label='Retirer'
              accessibilityLabel='Retirer mon statut'
              busy={removing}
              busyLabel='…'
              onPress={() => void removeStatus()}
              style={styles.half}
            />
          </View>
        </Card>
      ) : null}
      {statusError ? (
        <Text style={styles.statusError} accessibilityRole='alert'>
          {statusError}
        </Text>
      ) : null}
      <SecondaryButton
        tone='gold'
        label='Agenda des soirées'
        accessibilityLabel='Ouvrir l’agenda des soirées'
        onPress={() => navigation.navigate('Agenda')}
        testID='open-agenda'
      />
      {tonight.length ? (
        <>
          <SectionTitle
            title='Ce soir chez nos partenaires'
            action={{ label: 'Agenda', onPress: () => navigation.navigate('Agenda') }}
          />
          {tonight.slice(0, 3).map((item) => (
            <Pressable
              key={item.id}
              style={styles.venue}
              accessibilityRole='button'
              testID={`tonight-${item.id}`}
              onPress={() =>
                navigation.navigate('VenueDetail', {
                  venue: item.venueName,
                  venueId: item.venueId,
                })
              }
            >
              <View style={styles.venueIcon}>
                <Text style={styles.venueIconText}>✦</Text>
              </View>
              <View style={styles.venueCopy}>
                <Text style={styles.venueName}>{item.name}</Text>
                <Text style={styles.venueMeta}>
                  {item.venueName} · {formatClockText(new Date(item.startsAt))}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </>
      ) : null}
      {mapCard}
      <SectionTitle
        eyebrow={`${peopleOutTonight.length} plan${peopleOutTonight.length > 1 ? 's' : ''} partagé${peopleOutTonight.length > 1 ? 's' : ''}`.toLocaleUpperCase(
          'fr-FR',
        )}
        title='Qui sort ce soir ?'
      />
      {isBackendEnabled && remoteProfiles.isLoading && !peopleOutTonight.length ? (
        <LoadingSkeleton label={`Chargement des sorties dans ${city}…`} />
      ) : isBackendEnabled && remoteProfiles.isError && !peopleOutTonight.length ? (
        <ErrorState
          error={remoteProfiles.error}
          title='Sorties indisponibles'
          onRetry={() => void remoteProfiles.refetch()}
        />
      ) : peopleOutTonight.length ? (
        (showEveryone ? peopleOutTonight : peopleOutTonight.slice(0, FIRST_SHOWN)).map((person) => (
          <Tappable
            key={person.id}
            style={styles.personRow}
            accessibilityRole='button'
            onPress={() => goToProfile(navigation, person.id)}
          >
            {person.photo ? (
              <Image source={{ uri: person.photo }} style={styles.personPhoto} />
            ) : (
              <View style={[styles.personPhoto, styles.personPhotoFallback]}>
                <Text style={styles.personInitial}>{person.name.slice(0, 1).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.personCopy}>
              <Text style={styles.personName}>
                {person.name}, {person.age}
              </Text>
              <Text style={styles.personPlan} numberOfLines={1}>
                {person.status}
              </Text>
              <Text style={styles.personCity}>
                {person.city}
                {person.venue ? ` · ${person.venue}` : ''}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Tappable>
        ))
      ) : (
        <Text style={styles.peopleEmpty}>
          Les plans partagés apparaîtront ici. Ta position reste privée.
        </Text>
      )}
      {peopleOutTonight.length > FIRST_SHOWN ? (
        <SecondaryButton
          tone='pink'
          label={
            showEveryone ? 'Réduire la liste' : `Voir tout le monde (${peopleOutTonight.length})`
          }
          onPress={() => setShowEveryone((open) => !open)}
          testID='toggle-everyone'
        />
      ) : null}
      <SecondaryButton
        tone='gold'
        label='♛ Tes likes réciproques'
        onPress={() => navigation.navigate('WhoLikedMe')}
      />
      {venues.length || !tonight.length ? (
        <>
          <SectionTitle
            title='Les lieux du soir'
            action={{ label: 'Tout voir', onPress: () => navigation.navigate('Map') }}
          />
          {venues.length ? (
            venues.map((venue) => (
              <Pressable
                key={venue.name}
                style={styles.venue}
                onPress={() =>
                  navigation.navigate('VenueDetail', {
                    venue: venue.name,
                    count: venue.count,
                    kind: venue.type,
                  })
                }
              >
                <View style={styles.venueIcon}>
                  <Text style={styles.venueIconText}>⌖</Text>
                </View>
                <View style={styles.venueCopy}>
                  <Text style={styles.venueName}>
                    {venue.name} {venue.emoji}
                  </Text>
                  <Text style={styles.venueMeta}>
                    {venue.count} personnes · {venue.type}
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))
          ) : (
            <Text style={styles.peopleEmpty}>
              Aucun lieu renseigné ce soir pour le moment. Ouvre la carte pour explorer la zone.
            </Text>
          )}
        </>
      ) : null}
      {!isBackendEnabled || event ? (
        <Pressable
          onPress={() => navigation.navigate('Night')}
          accessibilityRole='button'
          style={styles.event}
        >
          <Image source={{ uri: demoPhotos.night }} style={styles.eventImage} />
          <View style={styles.eventShade} />
          <View style={styles.eventCopy}>
            <Text style={styles.eventEyebrow}>
              {event ? 'ÉVÉNEMENT TÉCAP' : 'ÉVÉNEMENT À CONFIRMER'}
            </Text>
            <Text style={styles.eventTitle}>On se capte IRL.</Text>
            <Text style={styles.eventMeta}>
              {event
                ? `${new Date(event.starts_at).toLocaleDateString('fr-FR')} · ${event.venue} · ${event.city}`
                : 'Aucune date ni aucun lieu confirmés'}
            </Text>
          </View>
          <View style={styles.eventCta}>
            <Text style={styles.eventCtaText}>Voir</Text>
          </View>
        </Pressable>
      ) : null}
      <Text style={styles.note}>
        Les lieux sont partagés volontairement. Aucune localisation individuelle n’est affichée.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: 120,
    gap: spacing.md,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  shield: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  location: { ...typography.caption, color: colors.mutedStrong, marginTop: 6 },
  title: { ...typography.screenTitle, color: colors.text },
  subtitle: { ...typography.body, color: colors.mutedStrong, marginTop: -spacing.xs },
  ctaFrame: { overflow: 'visible' },
  statusCta: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.pinkAction,
    borderRadius: radius.lg - 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    minHeight: 92,
  },
  pressed: { opacity: 0.9 },
  statusCtaCopy: { flex: 1 },
  statusCtaTitle: { ...typography.title, color: colors.onAccent },
  statusCtaSub: { ...typography.bodySmall, color: colors.onAccent, marginTop: 4 },
  statusCtaArrow: { color: colors.onAccent, fontSize: 30, marginLeft: spacing.sm },
  statusActions: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  statusError: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  myStatusTitle: { ...typography.cardTitle, color: colors.pinkLight },
  myStatusBody: { ...typography.body, color: colors.text },
  personPhotoFallback: { alignItems: 'center', justifyContent: 'center' },
  personInitial: { color: colors.mutedStrong, fontSize: 22, fontWeight: '700' },
  personRow: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.sm,
  },
  personPhoto: {
    width: 54,
    height: 54,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceStrong,
  },
  personCopy: { flex: 1, marginLeft: spacing.sm, gap: 3 },
  personName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  personPlan: { color: colors.pinkLight, fontSize: 13 },
  personCity: { color: colors.mutedStrong, fontSize: 12 },
  peopleEmpty: {
    ...typography.bodySmall,
    color: colors.mutedStrong,
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  mapCard: { padding: spacing.sm },
  mapCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 5,
    gap: spacing.sm,
  },
  mapHeadCopy: { flex: 1 },
  mapLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  mapPlaceholder: { height: 246, borderRadius: radius.md, backgroundColor: colors.surfaceStrong },
  mapLabel: { ...typography.eyebrow, color: colors.gold },
  mapTitle: { ...typography.cardTitle, color: colors.text, marginTop: 4 },
  mapSubtitle: { ...typography.caption, color: colors.mutedStrong, marginTop: 3 },
  mapFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  mapFooterText: { ...typography.caption, color: colors.mutedStrong },
  venue: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.sm,
  },
  venueIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.icon,
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  venueIconText: { color: colors.pink, fontSize: 20 },
  venueCopy: { flex: 1, marginLeft: spacing.sm },
  venueName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  venueMeta: { color: colors.mutedStrong, fontSize: 12, marginTop: 4 },
  chevron: { color: colors.mutedStrong, fontSize: 22 },
  event: {
    height: 150,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.gold,
    overflow: 'hidden',
    position: 'relative',
  },
  eventImage: { width: '100%', height: '100%' },
  eventShade: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.scrimStrong },
  eventCopy: { position: 'absolute', left: 15, bottom: 15, right: 110 },
  eventEyebrow: { ...typography.eyebrow, color: colors.gold },
  eventTitle: { ...typography.title, color: colors.text, marginTop: 5 },
  eventMeta: { ...typography.caption, color: colors.text, marginTop: 4 },
  eventCta: {
    position: 'absolute',
    right: 13,
    bottom: 14,
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  eventCtaText: { color: colors.onGold, fontSize: 13, fontWeight: '700' },
  note: { ...typography.caption, color: colors.mutedStrong, textAlign: 'center' },
});
