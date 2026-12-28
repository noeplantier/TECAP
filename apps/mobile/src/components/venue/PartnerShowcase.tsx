import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useActiveCitySlug, useAgenda, usePublishedVenues } from '../../hooks';
import { venuesInRange, type AgendaEvent } from '../../lib/agenda';
import { distanceKm, distanceLabel, type Position } from '../../lib/distance';
import { formatClockText } from '../../lib/pro';
import { isBackendEnabled } from '../../lib/runtime';
import { goToOutings, type NavigationProp } from '../../navigation/routes';
import type { PublicVenue } from '../../services';
import { useNearby } from '../../state/useNearby';
import { colors, spacing, typography } from '../../theme';
import { ErrorState } from '../StateViews';
import { LoadingSkeleton, SecondaryButton, SectionTitle } from '../ui';
import { HoloCard } from './HoloCard';
import { holoVenue } from './holoData';

const positionOf = (venue: PublicVenue): Position | null =>
  venue.latitude !== null && venue.longitude !== null
    ? { latitude: Number(venue.latitude), longitude: Number(venue.longitude) }
    : null;

/** "Ce soir · 21:00 · Soirée salsa", or the date of a later night. */
export function nextNightLabel(event: AgendaEvent, tonight: boolean): string {
  const start = new Date(event.startsAt);
  const day = tonight
    ? 'Ce soir'
    : start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `${day} · ${formatClockText(start)} · ${event.name}`;
}

/**
 * The partner venues of the city as holographic cards: nearest first once the person asks for
 * it, otherwise those with a night soonest. Only venues that exist; with none, an open seat.
 */
export function PartnerShowcase({ navigation }: { navigation: NavigationProp }) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - 56, 320);
  const citySlug = useActiveCitySlug();
  const venues = usePublishedVenues(citySlug);
  const agenda = useAgenda(citySlug);
  const { position, status, locate } = useNearby();

  const tonight = useMemo(() => venuesInRange(agenda.data ?? [], 'today'), [agenda.data]);
  const upcoming = useMemo(() => venuesInRange(agenda.data ?? [], 'all'), [agenda.data]);
  const cards = useMemo(() => {
    const list = (venues.data ?? []).map((venue) => {
      const place = positionOf(venue);
      return {
        venue,
        km: position && place ? distanceKm(position, place) : null,
        next: upcoming.get(venue.id),
      };
    });
    const soon = (item: (typeof list)[number]) =>
      item.next ? Date.parse(item.next.startsAt) : Number.MAX_SAFE_INTEGER;
    return list.sort((a, b) =>
      position
        ? (a.km ?? Number.MAX_SAFE_INTEGER) - (b.km ?? Number.MAX_SAFE_INTEGER)
        : soon(a) - soon(b) || a.venue.name.localeCompare(b.venue.name, 'fr-FR'),
    );
  }, [position, upcoming, venues.data]);

  return (
    <View style={styles.section} testID='partner-showcase'>
      <SectionTitle eyebrow='HOLO CARDS' title='Nos lieux partenaires' />
      {venues.isLoading ? (
        <LoadingSkeleton rows={2} label='Chargement des lieux partenaires' />
      ) : venues.isError ? (
        <ErrorState
          error={venues.error}
          title='Partenaires indisponibles'
          onRetry={() => void venues.refetch()}
        />
      ) : cards.length ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardWidth + spacing.md}
            decelerationRate='fast'
            contentContainerStyle={styles.row}
          >
            {cards.map(({ venue, km, next }) => (
              <HoloCard
                key={venue.id}
                width={cardWidth}
                venue={holoVenue(venue)}
                distance={km === null ? undefined : distanceLabel(km)}
                highlight={next ? nextNightLabel(next, tonight.has(venue.id)) : undefined}
                onPress={() =>
                  goToOutings(navigation, 'VenueDetail', { venue: venue.name, venueId: venue.id })
                }
                testID={`holo-${venue.id}`}
              />
            ))}
          </ScrollView>
          {position ? null : (
            <SecondaryButton
              tone='gold'
              label={status === 'locating' ? 'Localisation…' : 'Trier par distance'}
              busy={status === 'locating'}
              onPress={() => void locate()}
              testID='partners-nearby'
            />
          )}
          {status === 'denied' || status === 'error' ? (
            <Text style={styles.note} accessibilityLiveRegion='polite'>
              {status === 'denied'
                ? 'Localisation refusée : autorise-la dans les réglages pour trier par distance.'
                : 'Position indisponible pour l’instant.'}
            </Text>
          ) : (
            <Text style={styles.note}>
              Ta position reste sur ton appareil : aucun lieu ne la voit.
            </Text>
          )}
        </>
      ) : (
        <>
          <HoloCard
            eyebrow='ESPACE PARTENAIRE'
            venue={{
              name: 'Ton établissement ici',
              category: '',
              vibe: 'Une carte dorée à ton nom, tes soirées et tes offres devant les membres.',
              city: '',
            }}
            testID='holo-open-seat'
          />
          <Text style={styles.note}>
            {isBackendEnabled
              ? 'Aucun lieu partenaire n’est encore publié dans cette ville.'
              : 'Mode démo : les vraies cartes partenaires s’affichent avec le serveur.'}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  // Room for the gold halo, which a scroll view would otherwise cut.
  row: { gap: spacing.md, paddingVertical: spacing.lg, paddingHorizontal: spacing.xs },
  note: { ...typography.caption, color: colors.muted },
});
