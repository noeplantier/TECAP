import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Card } from '../ui';
import { directionsUrl, isHttpUrl } from '../../lib/pro';
import { colors, radius, spacing, typography } from '../../theme';

export type VenueSheetData = {
  name: string;
  categoryLabel: string | null;
  address: string;
  description: string;
  hours: string;
  vibe: string;
  practicalInfo: string;
  phone: string;
  website: string;
  logoUrl: string | null;
  photoUrls: string[];
  /** Where the venue placed its pin, or null. A venue is a public place. */
  position: { latitude: number; longitude: number } | null;
};

/**
 * A venue sheet as users see it. Used for the partner's preview and for the user-facing screen, so
 * what the partner checks is what is shown.
 */
export function VenueSheet({
  venue,
  testID = 'venue-sheet',
  showCover = true,
  showName = true,
}: {
  venue: VenueSheetData;
  testID?: string;
  /** False when the page already shows the first photo as its hero. */
  showCover?: boolean;
  /** False when the page header already says the name. */
  showName?: boolean;
}) {
  const photos = venue.photoUrls;
  return (
    <Card tone='pink' testID={testID}>
      {showCover && photos[0] ? (
        <Image
          source={{ uri: photos[0] }}
          style={styles.cover}
          resizeMode='cover'
          accessibilityLabel={`Photo de ${venue.name}`}
        />
      ) : null}
      <View style={styles.head}>
        {venue.logoUrl ? (
          <Image
            source={{ uri: venue.logoUrl }}
            style={styles.logo}
            resizeMode='cover'
            accessibilityLabel={`Logo de ${venue.name}`}
            testID={`${testID}-logo`}
          />
        ) : null}
        <View style={styles.headCopy}>
          {showName ? (
            <Text style={styles.name} accessibilityRole='header'>
              {venue.name || 'Nom du lieu'}
            </Text>
          ) : null}
          {venue.categoryLabel ? <Badge label={venue.categoryLabel} tone='gold' /> : null}
        </View>
      </View>
      {venue.vibe ? <Text style={styles.vibe}>{venue.vibe}</Text> : null}
      {venue.description ? <Text style={styles.body}>{venue.description}</Text> : null}
      <Line label='Adresse' value={venue.address} />
      <Line label='Horaires' value={venue.hours} />
      <Line label='Infos pratiques' value={venue.practicalInfo} />
      <Line label='Téléphone' value={venue.phone} />
      <Actions venue={venue} />
      {photos.length > (showCover ? 1 : 0) ? (
        <View style={styles.thumbs}>
          {photos.slice(showCover ? 1 : 0).map((uri) => (
            <Image key={uri} source={{ uri }} style={styles.thumb} resizeMode='cover' />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** The three things someone does with a venue: call it, open its site, go there. */
function Actions({ venue }: { venue: VenueSheetData }) {
  const phone = venue.phone.replace(/[^\d+]/g, '');
  const site = venue.website && isHttpUrl(venue.website) ? venue.website : null;
  const position = venue.position;
  if (!phone && !site && !position) return null;
  return (
    <View style={styles.actions}>
      {position ? (
        <Action
          label='Itinéraire'
          hint='Voir le lieu sur une carte'
          url={directionsUrl(position.latitude, position.longitude)}
        />
      ) : null}
      {phone ? (
        <Action label='Appeler' hint={`Appeler ${venue.phone}`} url={`tel:${phone}`} />
      ) : null}
      {site ? <Action label='Site' hint='Ouvrir le site' url={site} /> : null}
    </View>
  );
}

function Action({ label, hint, url }: { label: string; hint: string; url: string }) {
  return (
    <Pressable
      onPress={() => void Linking.openURL(url)}
      accessibilityRole='link'
      accessibilityLabel={hint}
      style={styles.action}
      testID={`venue-action-${label}`}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.body}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', height: 160, borderRadius: radius.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headCopy: { flex: 1, gap: spacing.xs, alignItems: 'flex-start' },
  logo: { width: 56, height: 56, borderRadius: radius.md },
  name: { ...typography.title, color: colors.text },
  vibe: { ...typography.bodySmall, color: colors.gold },
  body: { ...typography.body, color: colors.mutedStrong },
  label: { ...typography.eyebrow, color: colors.gold },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: {
    flexGrow: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.pink,
  },
  actionText: { ...typography.body, color: colors.text, fontWeight: '800' },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: { width: 72, height: 72, borderRadius: radius.sm },
});
