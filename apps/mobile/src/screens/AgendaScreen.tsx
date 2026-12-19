import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { Pill, ScreenHeader, SecondaryButton } from '../components/ui';
import { AgendaEventCard } from '../components/venue/AgendaEventCard';
import { EventCalendar } from '../components/venue/EventCalendar';
import { useActiveCitySlug, useAgenda, useMyEventInterest } from '../hooks';
import {
  applyAgendaFilter,
  DATE_RANGES,
  dayLabel,
  eventDays,
  groupByDay,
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
 * The upcoming events of the partner venues of a city, as a list by day or a calendar, filtered
 * by date, category and the user's own choices. Real data only: with no server there is nothing
 * to list.
 */
export function AgendaScreen({ navigation }: { navigation: Navigation }) {
  const city = useAppStore((state) => state.city);
  const citySlug = useActiveCitySlug();
  const agenda = useAgenda(citySlug);
  const interest = useMyEventInterest();
  const [filter, setFilter] = useState<AgendaFilter>(NO_FILTER);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [mineOnly, setMineOnly] = useState(false);
  const all = useMemo(() => agenda.data ?? [], [agenda.data]);
  const mine = interest.data;
  const hasMine = all.some((event) => mine?.[event.id]);
  const events = useMemo(
    () => (mineOnly && hasMine ? all.filter((event) => mine?.[event.id]) : all),
    [all, mine, mineOnly, hasMine],
  );

  // The calendar dots follow the date range and the category, but not the picked day itself.
  const inScope = useMemo(
    () => applyAgendaFilter(events, { ...filter, day: null }),
    [events, filter],
  );
  const visible = useMemo(() => applyAgendaFilter(events, filter), [events, filter]);
  const groups = useMemo(() => groupByDay(visible), [visible]);
  const days = useMemo(() => eventDays(inScope), [inScope]);
  const presentCategories = useMemo(
    () => CATEGORIES.filter((item) => all.some((event) => event.category === item.key)),
    [all],
  );
  const filtered =
    filter.range !== 'all' || filter.category !== 'all' || filter.day !== null || mineOnly;
  const reset = () => {
    setFilter(NO_FILTER);
    setMineOnly(false);
  };
  const back = () => (navigation.goBack ? navigation.goBack() : navigation.navigate('OutingsHome'));

  const openVenue = (event: AgendaEvent) =>
    navigation.navigate('VenueDetail', { venue: event.venueName, venueId: event.venueId });

  return (
    <ScrollView contentContainerStyle={styles.page} testID='agenda-screen'>
      <ScreenHeader
        kicker='AGENDA'
        title='Les soirées'
        subtitle={`Publiées par nos partenaires à ${city}.`}
        onBack={back}
      />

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
      ) : !all.length ? (
        <EmptyState
          icon='✦'
          title='Aucune soirée annoncée'
          body='Nos partenaires n’ont rien publié pour l’instant. Reviens bientôt.'
        />
      ) : (
        <>
          <Scroller label='Période'>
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
          </Scroller>
          {presentCategories.length > 1 || hasMine ? (
            <Scroller label='Catégorie et mes choix'>
              {hasMine ? (
                <Pill
                  label='Mes choix'
                  selected={mineOnly}
                  onPress={() => setMineOnly((value) => !value)}
                  testID='agenda-mine'
                />
              ) : null}
              {presentCategories.length > 1 ? (
                <>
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
                </>
              ) : null}
            </Scroller>
          ) : null}

          <View style={styles.views} accessibilityRole='tablist'>
            <Pill
              label='Liste'
              role='tab'
              selected={view === 'list'}
              onPress={() => {
                setView('list');
                setFilter((current) => ({ ...current, day: null }));
              }}
              testID='agenda-view-list'
            />
            <Pill
              label='Calendrier'
              role='tab'
              selected={view === 'calendar'}
              onPress={() => setView('calendar')}
              testID='agenda-view-calendar'
            />
          </View>

          {view === 'calendar' ? (
            <EventCalendar
              eventDays={days}
              selectedDay={filter.day}
              onSelectDay={(day) => setFilter((current) => ({ ...current, day }))}
            />
          ) : null}

          {groups.length ? (
            groups.map((group) => (
              <View key={group.key} style={styles.group}>
                <Text style={styles.day} accessibilityRole='header'>
                  {dayLabel(group.key)}
                </Text>
                {group.events.map((event) => (
                  <AgendaEventCard key={event.id} event={event} onOpenVenue={openVenue} />
                ))}
              </View>
            ))
          ) : (
            <View style={styles.group} testID='agenda-none'>
              <Text style={styles.noneText}>Aucune soirée ne correspond à ces choix.</Text>
              {filtered ? (
                <SecondaryButton label='Tout afficher' onPress={reset} testID='agenda-reset' />
              ) : null}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

/** One row of choices that scrolls sideways instead of wrapping onto several lines. */
function Scroller({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.pills}
      accessibilityLabel={label}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  pills: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs },
  views: { flexDirection: 'row', gap: spacing.sm },
  group: { gap: spacing.sm },
  day: { ...typography.title, color: colors.text },
  noneText: { ...typography.body, color: colors.mutedStrong },
});
