import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLikeQuota, usePeople, usePrefetchImages, useProfileActions } from '../../hooks';
import { activeFilterCount } from '../../lib/discoveryFilters';
import type { DemoProfile } from '../../lib/seedProfiles';
import { isBackendEnabled } from '../../lib/runtime';
import { goToOutings, goToProfile, goToShop, type NavigationProp } from '../../navigation/routes';
import { useAppStore } from '../../state/useAppStore';
import { colors, radius, spacing } from '../../theme';
import { FiltersSheet } from '../discover/FiltersSheet';
import { NoMoreProfiles } from '../discover/NoMoreProfiles';
import { QuotaBanner } from '../discover/QuotaBanner';
import { SkeletonCard } from '../discover/SkeletonCard';
import { NeonIcon, type NeonIconName } from '../NeonIcon';
import { ErrorState } from '../StateViews';
import { HudLine } from '../ui/HudLine';
import { Tappable } from '../ui/Tappable';
import { PersonTile } from './PersonTile';

type Category = 'all' | 'bar' | 'concert' | 'club' | 'event';

const categories: Array<{ id: Category; label: string; icon?: NeonIconName }> = [
  { id: 'all', label: 'Tout' },
  { id: 'bar', label: 'Bar', icon: 'wine-outline' },
  { id: 'concert', label: 'Concert', icon: 'musical-notes-outline' },
  { id: 'club', label: 'Club', icon: 'globe-outline' },
  { id: 'event', label: 'Event', icon: 'calendar-outline' },
];

const keywords: Record<Exclude<Category, 'all'>, string[]> = {
  bar: ['bar', 'verre', 'apero', 'cocktail', 'vin', 'pub', 'terrasse'],
  concert: ['concert', 'musique', 'live', 'jam', 'projection'],
  club: ['club', 'electro', 'dj', 'after', 'house', 'danse'],
  event: ['evenement', 'festival', 'soiree', 'concert', 'dj set', 'projection', 'salsa'],
};

function matchesCategory(profile: DemoProfile, category: Category) {
  if (category === 'all') return true;
  const text = `${profile.status ?? ''} ${profile.venue ?? ''} ${profile.interests.join(' ')}`
    .toLocaleLowerCase('fr-FR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return keywords[category].some((keyword) => text.includes(keyword));
}

/** One large card and four tiles; the rest is one tap away. */
const FIRST_SHOWN = 5;

/** The dating heart of Home: everyone to meet, each one a tap away. */
export function PeopleSection({ navigation }: { navigation: NavigationProp }) {
  const setFilters = useAppStore((state) => state.setDiscoverFilters);
  const locationConsent = useAppStore((state) => state.locationConsent);
  const subscription = useAppStore((state) => state.subscription);
  const demoLikesLeft = useAppStore((state) => state.likesRemaining());
  const { people, filters, remote } = usePeople();
  const { choose } = useProfileActions(navigation);
  const quota = useLikeQuota();
  const [category, setCategory] = useState<Category>('all');
  const [expanded, setExpanded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = people.filter((profile) => matchesCategory(profile, category));
  const shown = expanded ? filtered : filtered.slice(0, FIRST_SHOWN);
  usePrefetchImages(filtered.slice(0, FIRST_SHOWN).map((profile) => profile.photo));

  const filterCount = activeFilterCount(filters);
  const premium = isBackendEnabled ? (quota.data?.premium ?? false) : subscription === 'premium';
  const likesLeft = isBackendEnabled ? quota.data?.remaining : demoLikesLeft;
  const exhausted = !premium && likesLeft === 0;
  const quotaText = premium
    ? 'Likes illimités'
    : likesLeft === undefined || likesLeft === null
      ? 'Quota : 25 likes / 24 h'
      : `${likesLeft} like${likesLeft > 1 ? 's' : ''} restant${likesLeft > 1 ? 's' : ''} sur 25`;

  const like = async (profile: DemoProfile) => {
    setNotice(null);
    const result = await choose(profile, 'like');
    if (result.status === 'done') setNotice(`Like envoyé à ${profile.name} ✦`);
    else if (result.status === 'refused') setNotice(result.message);
  };

  const loading = isBackendEnabled && !people.length && (remote.isLoading || remote.isFetching);

  return (
    <View style={styles.section} testID='people'>
      <View style={styles.head}>
        <View style={styles.titles}>
          <View style={styles.titleRow}>
            <Text style={styles.title} accessibilityRole='header'>
              Rencontres
            </Text>
            {!isBackendEnabled ? <Text style={styles.demo}>DÉMO</Text> : null}
          </View>
          <HudLine />
        </View>
        <Tappable
          onPress={() => setFiltersOpen(true)}
          accessibilityLabel={
            filterCount ? `Filtres, ${filterCount} actif${filterCount > 1 ? 's' : ''}` : 'Filtres'
          }
          style={styles.filterButton}
        >
          <NeonIcon
            name='options-outline'
            size={20}
            tone='none'
            color={filterCount ? colors.pinkLight : colors.text}
          />
        </Tappable>
      </View>

      <Tappable
        onPress={() => goToShop(navigation)}
        accessibilityLabel={`${quotaText}, voir Premium`}
        style={styles.quota}
      >
        <Text style={styles.quotaText}>{quotaText}</Text>
        <Text style={styles.quotaLink}>{premium ? 'Premium actif' : 'Premium ›'}</Text>
      </Tappable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {categories.map((item) => {
          const active = category === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setCategory(item.id)}
              accessibilityRole='button'
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.chip,
                active && styles.chipOn,
                pressed && styles.pressed,
              ]}
            >
              {item.icon ? (
                <NeonIcon
                  name={item.icon}
                  size={13}
                  tone='none'
                  color={active ? colors.gold : colors.mutedStrong}
                />
              ) : null}
              <Text style={[styles.chipText, active && styles.chipTextOn]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {exhausted ? (
        <QuotaBanner resetsAt={quota.data?.resetsAt} onOpenShop={() => goToShop(navigation)} />
      ) : null}
      {notice ? (
        <Text style={styles.notice} accessibilityLiveRegion='polite'>
          {notice}
        </Text>
      ) : null}

      {isBackendEnabled && remote.isError && !people.length ? (
        <ErrorState
          error={remote.error}
          title='Profils indisponibles'
          onRetry={() => void remote.refetch()}
        />
      ) : loading ? (
        <View style={styles.skeleton}>
          <SkeletonCard />
        </View>
      ) : !people.length ? (
        <NoMoreProfiles
          filtersActive={filterCount > 0}
          refreshing={isBackendEnabled && remote.isFetching}
          onRefresh={() => void remote.refetch()}
          onEditFilters={() => setFiltersOpen(true)}
          onOpenOutings={() => goToOutings(navigation)}
        />
      ) : !filtered.length ? (
        <Tappable onPress={() => setCategory('all')} style={styles.more}>
          <Text style={styles.moreText}>Personne ici pour le moment · Tout voir</Text>
        </Tappable>
      ) : (
        <View style={styles.grid}>
          {shown.map((profile, index) => (
            <PersonTile
              key={profile.id}
              profile={profile}
              wide={index === 0}
              onOpen={() => goToProfile(navigation, profile.id)}
              onLike={() => void like(profile)}
            />
          ))}
        </View>
      )}

      {filtered.length > FIRST_SHOWN ? (
        <Tappable onPress={() => setExpanded((value) => !value)} style={styles.more}>
          <Text style={styles.moreText}>
            {expanded ? 'Réduire' : `Voir les ${filtered.length} profils`}
          </Text>
        </Tappable>
      ) : null}

      <FiltersSheet
        visible={filtersOpen}
        filters={filters}
        distanceAvailable={!isBackendEnabled || locationConsent === 'granted'}
        onApply={(next) => {
          setFilters(next);
          setFiltersOpen(false);
        }}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.xl, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titles: { gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  demo: { color: colors.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  quota: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quotaText: { color: colors.muted, fontSize: 13 },
  quotaLink: { color: colors.gold, fontSize: 13, fontWeight: '700' },
  chips: { gap: 8 },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipOn: { borderColor: colors.gold, backgroundColor: colors.goldWash },
  chipText: { color: colors.mutedStrong, fontSize: 13 },
  chipTextOn: { color: colors.gold, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  notice: { color: colors.goldLight, fontSize: 13, fontWeight: '700' },
  skeleton: { height: 320 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  more: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.goldEdge,
  },
  moreText: { color: colors.gold, fontSize: 13, fontWeight: '700' },
});
