import { LinearGradient } from 'expo-linear-gradient';
import { Tappable } from './ui/Tappable';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePartnerFeed } from '../hooks';
import { formatEventWhen } from '../lib/pro';
import { isBackendEnabled } from '../lib/runtime';
import { goToOutings, type NavigationProp } from '../navigation/routes';
import type { PartnerFeedItem } from '../services';
import { colors, gradients, radius } from '../theme';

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
  variant = 'compact',
  excludeKeys,
}: {
  citySlug: string;
  navigation: NavigationProp;
  showEmpty?: boolean;
  title?: string;
  limit?: number;
  /** `large`: one illustrated card per item with its single call to action. */
  variant?: 'compact' | 'large';
  /** `event-<id>` / `offer-<id>` already shown elsewhere on the page. */
  excludeKeys?: ReadonlySet<string>;
}) {
  const feed = usePartnerFeed(citySlug);
  const items = [...(feed.data?.events ?? []), ...(feed.data?.offers ?? [])]
    .filter((item) => !excludeKeys?.has(`${item.kind}-${item.id}`))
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
      {items.map((item) => {
        const open = () => goToOutings(navigation, 'VenueDetail', { venue: item.venueName });
        if (variant === 'large')
          return (
            <View
              key={`${item.kind}-${item.id}`}
              style={styles.largeCard}
              testID={`partner-${item.kind}-${item.id}`}
            >
              {/* A shortcut for the finger: the button below stays the one announced. */}
              <Tappable onPress={open} accessible={false} style={styles.largeMedia}>
                {item.photoUrl ? (
                  <Image
                    source={{ uri: item.photoUrl }}
                    style={styles.largePhoto}
                    resizeMode='cover'
                  />
                ) : (
                  <View style={[styles.largePhoto, styles.noPhoto]} />
                )}
                <LinearGradient
                  pointerEvents='none'
                  colors={gradients.cardOverlay}
                  start={{ x: 0.5, y: 0.15 }}
                  end={{ x: 0.5, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <Text style={[styles.chip, item.promoted && styles.chipPromoted]}>
                  {partnerLabel(item)}
                </Text>
                <View style={styles.largeCopy}>
                  <Text style={styles.largeTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.largeMeta} numberOfLines={1}>
                    {item.venueName} · {untilText(item)}
                  </Text>
                </View>
              </Tappable>
              <Pressable
                onPress={open}
                accessibilityRole='button'
                accessibilityLabel={`${item.kind === 'offer' ? 'Voir l’offre' : 'Voir le lieu'} : ${item.title}, ${item.venueName}`}
                testID={`partner-cta-${item.kind}-${item.id}`}
                style={({ pressed }) => [styles.largeCta, pressed && styles.pressed]}
              >
                <Text style={styles.largeCtaText}>
                  {item.kind === 'offer' ? 'Voir l’offre' : 'Voir le lieu'}
                </Text>
              </Pressable>
            </View>
          );
        return (
          <Tappable
            key={`${item.kind}-${item.id}`}
            onPress={open}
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
          </Tappable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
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
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  labelPromoted: { color: colors.goldLight },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  meta: { color: colors.mutedStrong, fontSize: 13 },
  largeCard: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  largeMedia: { height: 190, justifyContent: 'flex-end', backgroundColor: colors.surfaceStrong },
  largePhoto: { ...StyleSheet.absoluteFillObject },
  chip: {
    position: 'absolute',
    top: 12,
    left: 12,
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    backgroundColor: colors.overlay,
    borderWidth: 1,
    borderColor: colors.lineBright,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  chipPromoted: { color: colors.goldLight, borderColor: colors.goldSoft },
  largeCopy: { padding: 14, gap: 2 },
  largeTitle: { color: colors.text, fontSize: 20, lineHeight: 25, fontWeight: '700' },
  largeMeta: { color: colors.mutedStrong, fontSize: 13 },
  largeCta: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pinkAction,
  },
  largeCtaText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.85 },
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
