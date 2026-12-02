import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePartnerFeed } from '../hooks';
import { formatEventWhen } from '../lib/pro';
import { isBackendEnabled } from '../lib/runtime';
import { goToOutings, type NavigationProp } from '../navigation/routes';
import type { PartnerFeedItem } from '../services';
import { colors, radius } from '../theme';

/** "Sponsorisé" only for a venue TÉCAP spotlighted; every other partner item says "Partenaire". */
export function partnerLabel(item: Pick<PartnerFeedItem, 'promoted'>): 'Sponsorisé' | 'Partenaire' {
  return item.promoted ? 'Sponsorisé' : 'Partenaire';
}

function untilText(item: PartnerFeedItem): string {
  return item.kind === 'event'
    ? formatEventWhen(item.when)
    : `Offre exclusive · jusqu’au ${new Date(item.when).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
}

/**
 * Events and exclusive offers published by partner venues of a city. Real data only: with no
 * server or nothing published there is nothing to invent, so it shows an empty state
 * (`showEmpty`) or nothing at all.
 */
export function PartnerFeed({
  citySlug,
  navigation,
  showEmpty = false,
  title = 'Chez nos partenaires',
  limit = 4,
}: {
  citySlug: string;
  navigation: NavigationProp;
  showEmpty?: boolean;
  title?: string;
  limit?: number;
}) {
  const feed = usePartnerFeed(citySlug);
  const items = [...(feed.data?.events ?? []), ...(feed.data?.offers ?? [])]
    .sort((a, b) => Number(b.promoted) - Number(a.promoted))
    .slice(0, limit);

  if (!isBackendEnabled || feed.isLoading || feed.isError || items.length === 0) {
    if (!showEmpty) return null;
    return (
      <View style={styles.empty} testID='partner-feed-empty'>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.emptyText}>
          {feed.isError
            ? 'Propositions partenaires indisponibles pour le moment.'
            : 'Aucune proposition partenaire pour l’instant.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.section} testID='partner-feed'>
      <Text style={styles.sectionTitle} accessibilityRole='header'>
        {title}
      </Text>
      {items.map((item) => (
        <Pressable
          key={`${item.kind}-${item.id}`}
          onPress={() => goToOutings(navigation, 'VenueDetail', { venue: item.venueName })}
          accessibilityRole='button'
          accessibilityLabel={`${partnerLabel(item)} : ${item.title}, ${item.venueName}`}
          testID={`partner-${item.kind}-${item.id}`}
          style={styles.card}
        >
          {item.photoUrl ? (
            <Image source={{ uri: item.photoUrl }} style={styles.photo} resizeMode='cover' />
          ) : (
            <View style={[styles.photo, styles.noPhoto]} />
          )}
          <View style={styles.copy}>
            <Text style={[styles.label, item.promoted && styles.labelPromoted]}>
              {partnerLabel(item)}
            </Text>
            <Text style={styles.title} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {item.venueName}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {untilText(item)}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '900' },
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 10,
    minHeight: 96,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  photo: { width: 76, height: 76, borderRadius: radius.md, alignSelf: 'center' },
  noPhoto: { backgroundColor: colors.surfaceStrong },
  copy: { flex: 1, justifyContent: 'center', gap: 2 },
  label: {
    alignSelf: 'flex-start',
    color: colors.mutedStrong,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  labelPromoted: { color: colors.goldLight },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  meta: { color: colors.mutedStrong, fontSize: 13 },
  empty: {
    gap: 6,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
