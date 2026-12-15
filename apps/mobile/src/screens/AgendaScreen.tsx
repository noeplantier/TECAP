import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { Pill, SecondaryButton } from '../components/ui';
import { AgendaEventCard } from '../components/venue/AgendaEventCard';
import { EventCalendar } from '../components/venue/EventCalendar';
import { useActiveCitySlug, useAgenda } from '../hooks';
import {
  applyAgendaFilter,
  DATE_RANGES,
  eventDays,
  NO_FILTER,
  type AgendaEvent,
  type AgendaFilter,
} from '../lib/agenda';
import { CATEGORIES } from '../lib/pro';
import { isBackendEnabled } from '../lib/runtime';
import { useAppStore } from '../state/useAppStore';
import { colors, spacing, typography } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };

/**
 * The upcoming events of the partner venues of a city, as a calendar and a list, filtered by
 * date and category. Real data only: with no server there is nothing to list.
 */
export function AgendaScreen({ navigation }: { navigation: Navigation }) {
  const city = useAppStore((state) => state.city);
  const citySlug = useActiveCitySlug();
  const agenda = useAgenda(citySlug);
  const [filter, setFilter] = useState<AgendaFilter>(NO_FILTER);
  const events = useMemo(() => agenda.data ?? [], [agenda.data]);

  // The calendar dots follow the date range and the category, but not the picked day itself.
  const inScope = useMemo(
    () => applyAgendaFilter(events, { ...filter, day: null }),
    [events, filter],
  );
  const visible = useMemo(() => applyAgendaFilter(events, filter), [events, filter]);
  const days = useMemo(() => eventDays(inScope), [inScope]);
  const presentCategories = useMemo(
    () => CATEGORIES.filter((item) => events.some((event) => event.category === item.key)),
    [events],
  );
  const filtered = filter.range !== 'all' || filter.category !== 'all' || filter.day !== null;

  const openVenue = (event: AgendaEvent) =>
    navigation.navigate('VenueDetail', { venue: event.venueName, venueId: event.venueId });

  return (
    <ScrollView contentContainerStyle={styles.page} testID='agenda-screen'>
      <BrandLogo size='small' />
      <Text style={styles.title} accessibilityRole='header'>
        Agenda
      </Text>
      <Text style={styles.subtitle}>Les soirées publiées par nos partenaires à {city}.</Text>

      {!isBackendEnabled ? (
        <EmptyState
          icon='✦'
          title='Mode démo'
          body='L’agenda vient des établissements partenaires : il s’affiche avec le serveur, jamais avec des soirées d’exemple.'
        />
      ) : agenda.isLoading ? (
        <LoadingState label='Chargement de l’agenda…' />
      ) : agenda.isError ? (
        <ErrorState
          error={agenda.error}
          title='Agenda indisponible'
          onRetry={() => void agenda.refetch()}
        />
      ) : !events.length ? (
        <EmptyState
          icon='✦'
          title='Aucune soirée annoncée'
          body='Nos partenaires n’ont rien publié pour l’instant. Reviens bientôt.'
        />
      ) : (
        <>
          <View style={styles.pills} accessibilityRole='tablist'>
            {DATE_RANGES.map((item) => (
              <Pill
                key={item.key}
                label={item.label}
                role='tab'
                selected={filter.range === item.key}
                onPress={() => setFilter((current) => ({ ...current, range: item.key, day: null }))}
                testID={`agenda-range-${item.key}`}
              />
            ))}
          </View>
          {presentCategories.length > 1 ? (
            <View style={styles.pills} accessibilityRole='tablist'>
              <Pill
                label='Toutes catégories'
                role='tab'
                tone='gold'
                selected={filter.category === 'all'}
                onPress={() => setFilter((current) => ({ ...current, category: 'all' }))}
                testID='agenda-category-all'
              />
              {presentCategories.map((item) => (
                <Pill
                  key={item.key}
                  label={item.label}
                  role='tab'
                  tone='gold'
                  selected={filter.category === item.key}
                  onPress={() => setFilter((current) => ({ ...current, category: item.key }))}
                  testID={`agenda-category-${item.key}`}
                />
              ))}
            </View>
          ) : null}

          <EventCalendar
            eventDays={days}
            selectedDay={filter.day}
            onSelectDay={(day) => setFilter((current) => ({ ...current, day }))}
          />

          {visible.length ? (
            visible.map((event) => (
              <AgendaEventCard key={event.id} event={event} onOpenVenue={openVenue} />
            ))
          ) : (
            <View style={styles.none} testID='agenda-none'>
              <Text style={styles.noneText}>Aucune soirée ne correspond à ces choix.</Text>
              {filtered ? (
                <SecondaryButton
                  label='Tout afficher'
                  onPress={() => setFilter(NO_FILTER)}
                  testID='agenda-reset'
                />
              ) : null}
            </View>
          )}
        </>
      )}
      <SecondaryButton label='Retour' onPress={() => navigation.goBack?.()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  title: { ...typography.display, color: colors.text },
  subtitle: { ...typography.body, color: colors.mutedStrong },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  none: { gap: spacing.sm },
  noneText: { ...typography.body, color: colors.mutedStrong },
});
