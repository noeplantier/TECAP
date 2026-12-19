import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { NeonIcon } from '../components/NeonIcon';
import { Pill, PrimaryButton, SecondaryButton } from '../components/ui';
import { openPoi, PoiModal } from '../components/PoiModal';
import { type MapMarker, MapCanvas } from '../components/MapCanvas';
import { venuesInRange, type AgendaEvent } from '../lib/agenda';
import { type TecapPoi } from '../lib/mapData';
import { formatEventWhen } from '../lib/pro';
import {
  useDeletePrivateLocation,
  toCitySlug,
  useAgenda,
  useMapPois,
  useMapRealtime,
  useSavePrivateLocation,
  useUpdateOwnProfile,
} from '../hooks';
import { isBackendEnabled } from '../lib/runtime';
import { requestApproximateLocation } from '../lib/geolocation';
import { useAppStore } from '../state/useAppStore';
import { colors, glow, radius, spacing } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type Filter =
  'all' | 'tonight' | 'weekend' | 'bar' | 'restaurant' | 'concert' | 'club' | 'tecap_event';

const filters: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Tout' },
  { id: 'tonight', label: 'Ce soir' },
  { id: 'weekend', label: 'Ce week-end' },
  { id: 'bar', label: 'Bars' },
  { id: 'restaurant', label: 'Restaurants' },
  { id: 'concert', label: 'Concerts' },
  { id: 'club', label: 'Clubs' },
  { id: 'tecap_event', label: 'TÉCAP Night' },
];

function matchesFilter(
  poi: TecapPoi,
  filter: Filter,
  tonight: ReadonlyMap<string, AgendaEvent>,
  weekend: ReadonlyMap<string, AgendaEvent>,
) {
  if (filter === 'all') return true;
  // A partner venue counts for a date when it has an event then.
  if (filter === 'tonight')
    return (
      poi.category === 'hotspot' ||
      poi.participantCount > 0 ||
      Boolean(poi.venueId && tonight.has(poi.venueId))
    );
  if (filter === 'weekend') return Boolean(poi.venueId && weekend.has(poi.venueId));
  return poi.category === filter;
}

export function MapScreen({ navigation }: { navigation: Navigation }) {
  const city = useAppStore((state) => state.city);
  const setCity = useAppStore((state) => state.setCity);
  const locationConsent = useAppStore((state) => state.locationConsent);
  const mapVisible = useAppStore((state) => state.mapVisible);
  const approximateLocation = useAppStore((state) => state.approximateLocation);
  const setLocationConsent = useAppStore((state) => state.setLocationConsent);
  const setMapVisible = useAppStore((state) => state.setMapVisible);
  const setApproximateLocation = useAppStore((state) => state.setApproximateLocation);
  const savePosition = useSavePrivateLocation();
  const removePosition = useDeletePrivateLocation();
  const updateProfile = useUpdateOwnProfile();
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedPoi, setSelectedPoi] = useState<TecapPoi | null>(null);
  const {
    launchAreasQuery,
    citySlug,
    mapCenter,
    pois: allPois,
    poisQuery,
    hotspotsQuery,
  } = useMapPois(city);
  const agenda = useAgenda(citySlug);
  const tonight = useMemo(() => venuesInRange(agenda.data ?? [], 'today'), [agenda.data]);
  const weekend = useMemo(() => venuesInRange(agenda.data ?? [], 'weekend'), [agenda.data]);
  const upcoming = useMemo(() => venuesInRange(agenda.data ?? [], 'all'), [agenda.data]);
  const visiblePois = useMemo(
    () => allPois.filter((poi) => matchesFilter(poi, filter, tonight, weekend)),
    [allPois, filter, tonight, weekend],
  );
  // The card of a partner venue says what is next there.
  const shownPoi = useMemo(() => {
    const next = selectedPoi?.venueId ? upcoming.get(selectedPoi.venueId) : undefined;
    return selectedPoi && next
      ? { ...selectedPoi, startsAt: `${formatEventWhen(next.startsAt)} · ${next.name}` }
      : selectedPoi;
  }, [selectedPoi, upcoming]);
  const activePeople = useMemo(
    () => visiblePois.reduce((sum, poi) => sum + poi.participantCount, 0),
    [visiblePois],
  );
  const mapRegion = useMemo(
    () => ({
      ...mapCenter,
      latitudeDelta: 0.12,
      longitudeDelta: 0.12,
    }),
    [mapCenter],
  );

  useMapRealtime(citySlug, city);

  const applyApproximateLocation = async () => {
    const result = await requestApproximateLocation();
    if (result.status === 'denied') {
      setLocationConsent('denied');
      setApproximateLocation(undefined);
      Alert.alert(
        'Position non activée',
        `La carte reste centrée sur ${city} sans exposer ta position exacte.`,
      );
      return;
    }
    const previousConsent = locationConsent;
    const previousLocation = approximateLocation;
    const next = {
      latitude: result.latitude,
      longitude: result.longitude,
      accuracyM: result.accuracyM,
      updatedAt: Date.now(),
    };
    setLocationConsent('granted');
    setApproximateLocation(next);
    if (isBackendEnabled && Platform.OS !== 'web') {
      try {
        await savePosition.mutateAsync(next);
      } catch {
        setLocationConsent(previousConsent);
        setApproximateLocation(previousLocation);
        Alert.alert(
          'Position non enregistrée',
          'Impossible d’enregistrer ta zone privée pour le moment. Réessaie.',
        );
        return;
      }
    }
    Alert.alert(
      'Position approximative activée',
      'Elle reste privée et sert uniquement à améliorer ta zone.',
    );
  };

  const chooseCity = () => {
    const names = launchAreasQuery.data?.map((area) => area.name) ?? [city];
    const selectCity = async (name: string) => {
      const previousCity = city;
      const area = launchAreasQuery.data?.find((item) => item.name === name);
      setCity(name);
      if (!isBackendEnabled) return;
      try {
        await updateProfile.mutateAsync({ city: name, city_slug: area?.slug ?? toCitySlug(name) });
      } catch {
        setCity(previousCity);
        Alert.alert(
          'Ville non enregistrée',
          'Impossible de mettre à jour ta ville côté serveur. Réessaie.',
        );
      }
    };
    Alert.alert('Choisir ma ville', 'La ville filtre les profils et les sorties partagées.', [
      ...names.map((name) => ({ text: name, onPress: () => void selectCity(name) })),
      { text: 'Annuler', onPress: () => undefined },
    ]);
  };

  const toggleVisibility = async () => {
    const previous = mapVisible;
    const next = !previous;
    setMapVisible(next);
    if (isBackendEnabled) {
      try {
        await updateProfile.mutateAsync({ discover_visible: next });
      } catch {
        setMapVisible(previous);
        Alert.alert(
          'Visibilité inchangée',
          'Impossible d’enregistrer ce réglage sur le serveur. Réessaie.',
        );
      }
    }
  };

  const clearPrivateLocation = async () => {
    const previousConsent = locationConsent;
    const previousLocation = approximateLocation;
    setLocationConsent('unknown');
    setApproximateLocation(undefined);
    if (isBackendEnabled) {
      try {
        await removePosition.mutateAsync();
      } catch {
        setLocationConsent(previousConsent);
        setApproximateLocation(previousLocation);
        Alert.alert(
          'Suppression impossible',
          'Ta position privée n’a pas pu être supprimée côté serveur.',
        );
        return;
      }
    }
    Alert.alert('Position supprimée', 'TÉCAP utilise désormais ta ville manuelle.');
  };

  const openPoiAction = (poi: TecapPoi) => {
    setSelectedPoi(null);
    openPoi(navigation, poi);
  };

  const backendError = isBackendEnabled && (poisQuery.isError || hotspotsQuery.isError);
  const retryBackendQueries = () => {
    void poisQuery.refetch();
    void hotspotsQuery.refetch();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={() =>
            navigation.goBack ? navigation.goBack() : navigation.navigate('OutingsHome')
          }
          accessibilityLabel='Retour'

          accessibilityRole='button'
          style={styles.backButton}
        >
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <View style={styles.brandHeader}>
          <BrandLogo size='small' />
          <Text style={styles.context}>TÉCAP MAP · {city.toUpperCase()}</Text>
        </View>
        <NeonIcon name='information-circle-outline' size={21} tone='gold' />
      </View>
      <View style={styles.titleRow}>
        <View style={styles.titleCopy}>
          <View style={styles.kickerRow}>
            <NeonIcon name='map-outline' size={14} tone='pink' />
            <Text style={styles.kicker}>CARTE SOCIALE · CE SOIR</Text>
          </View>
          <Text style={styles.title}>Qui sort ce soir ?</Text>
          <Text style={styles.subtitle}>
            Des lieux choisis, des événements et des zones d’ambiance autour de toi.
          </Text>
        </View>
        <View style={styles.peopleBadge}>
          <Text style={styles.peopleCount}>
            {isBackendEnabled && poisQuery.isLoading && !allPois.length ? '…' : activePeople}
          </Text>
          <Text style={styles.peopleLabel}>plans partagés</Text>
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
      >
        {filters.map((item) => (
          <Pill
            key={item.id}
            label={item.label}
            selected={filter === item.id}
            onPress={() => setFilter(item.id)}
          />
        ))}
      </ScrollView>
      {backendError && (
        <View style={styles.errorCard} accessibilityRole='alert'>
          <View style={styles.errorCopy}>
            <Text style={styles.errorTitle}>Lieux indisponibles pour le moment</Text>
            <Text style={styles.errorBody}>
              Impossible de charger les points d’intérêt ou les zones actives depuis le serveur.
            </Text>
          </View>
          <SecondaryButton tone='pink' label='Réessayer' onPress={retryBackendQueries} />
        </View>
      )}
      <MapCanvas
        initialRegion={mapRegion}
        markers={visiblePois as MapMarker[]}
        onMarkerPress={setSelectedPoi}
      />
      <View style={styles.mapActions}>
        <PrimaryButton
          label='T’as quoi de prévu ce soir ?'
          onPress={() => navigation.navigate('EveningStatus')}
          icon={<NeonIcon name='heart' size={18} tone='none' color={colors.onAccent} />}
        />
        <SecondaryButton
          tone='gold'
          label='Qui sort ce soir ?'
          onPress={() => navigation.navigate('OutingsHome')}
        />
      </View>
      <PoiModal poi={shownPoi} onClose={() => setSelectedPoi(null)} onAction={openPoiAction} />
      <View style={styles.privacyCard}>
        <View style={styles.privacyCopy}>
          <Text style={styles.privacyTitle}>Visibilité volontaire uniquement</Text>
          <Text style={styles.privacyBody}>
            Les markers sont des lieux choisis ou des groupes anonymisés. Jamais une position
            exacte.
          </Text>
        </View>
        <Pressable
          onPress={toggleVisibility}
          accessibilityRole='switch'
          accessibilityState={{ checked: mapVisible }}
          accessibilityLabel='Visibilité sur la carte'
          // The track stays small; the touch area is at least 44 px high.
          hitSlop={8}
          style={[styles.switch, mapVisible && styles.switchOn]}
        >
          <View style={[styles.switchThumb, mapVisible && styles.switchThumbOn]} />
        </Pressable>
      </View>
      <View style={styles.locationCard}>
        <Text style={styles.locationTitle}>Ta zone de découverte · {city}</Text>
        <Text style={styles.locationBody}>
          {locationConsent === 'granted'
            ? `Position approximative activée${approximateLocation?.accuracyM ? ` · précision ${Math.round(approximateLocation.accuracyM)} m` : ''}.`
            : 'La carte reste sur une zone publique tant que tu ne partages rien.'}
        </Text>
        <View style={styles.locationActions}>
          <SecondaryButton
            tone='gold'
            label='Utiliser ma position'
            onPress={() => void applyApproximateLocation()}
          />
          <SecondaryButton label='Choisir ma ville' onPress={chooseCity} />
          {locationConsent === 'granted' && (
            <SecondaryButton
              tone='danger'
              label='Supprimer'
              accessibilityLabel='Supprimer ma position'
              onPress={() => void clearPrivateLocation()}
            />
          )}
        </View>
      </View>
      <Text style={styles.note}>
        Les coordonnées démo sont approximatives. Un statut de sortie n’est jamais une preuve de
        présence ni un consentement.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingTop: 28,
    paddingBottom: 112,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: {
    color: colors.text,
    fontSize: 32,
    textShadowColor: colors.pinkGlow,
    textShadowRadius: 10,
  },
  brandHeader: { alignItems: 'center', gap: 2 },
  context: { color: colors.goldLight, fontSize: 11, letterSpacing: 1.2, fontWeight: '900' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 22, marginBottom: 14 },
  titleCopy: { flex: 1, paddingRight: 10 },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { color: colors.pinkLight, fontSize: 12, letterSpacing: 1.4, fontWeight: '900' },
  title: {
    color: colors.text,
    fontSize: 29,
    lineHeight: 33,
    fontWeight: '900',
    marginTop: 5,
    textShadowColor: colors.pinkGlow,
    textShadowRadius: 10,
  },
  subtitle: { color: colors.mutedStrong, fontSize: 12, lineHeight: 17, marginTop: 7 },
  peopleBadge: {
    width: 72,
    borderRadius: radius.md,
    borderColor: colors.gold,
    borderWidth: 1,
    backgroundColor: colors.goldWash,
    padding: 9,
    alignItems: 'center',
    ...glow.gold,
  },
  peopleCount: { color: colors.goldLight, fontSize: 22, fontWeight: '900' },
  peopleLabel: { color: colors.mutedStrong, fontSize: 11, textAlign: 'center' },
  filters: { gap: 8, paddingBottom: 14 },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.surface,
  },
  errorCopy: { flex: 1 },
  errorTitle: { color: colors.text, fontSize: 12, fontWeight: '900' },
  errorBody: { color: colors.mutedStrong, fontSize: 12, lineHeight: 17, marginTop: 2 },
  mapActions: { gap: 8, marginTop: 10 },
  privacyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    padding: 13,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  privacyCopy: { flex: 1, paddingRight: 12 },
  privacyTitle: { color: colors.text, fontSize: 12, fontWeight: '900' },
  privacyBody: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
  switch: {
    width: 48,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.line,
    padding: 3,
    justifyContent: 'center',
  },
  switchOn: { backgroundColor: colors.pink, ...glow.pink },
  switchThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.text },
  switchThumbOn: { alignSelf: 'flex-end', backgroundColor: colors.canvas },
  locationCard: {
    marginTop: 10,
    padding: 13,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    backgroundColor: colors.goldWash,
  },
  locationTitle: { color: colors.goldLight, fontSize: 12, fontWeight: '900' },
  locationBody: { color: colors.mutedStrong, fontSize: 12, lineHeight: 17, marginTop: 4 },
  locationActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 18 },
});
