import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Card } from '../ui';
import { isHttpUrl } from '../../lib/pro';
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
  /** True when the venue has a position on the map. */
  onMap: boolean;
};

/**
 * A venue sheet as users see it. Used for the partner's preview and for the user-facing screen, so
 * what the partner checks is what is shown.
 */
export function VenueSheet({
  venue,
  testID = 'venue-sheet',
  showCover = true,
}: {
  venue: VenueSheetData;
  testID?: string;
  /** False when the page already shows the first photo as its hero. */
  showCover?: boolean;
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
          <Text style={styles.name} accessibilityRole='header'>
            {venue.name || 'Nom du lieu'}
          </Text>
          {venue.categoryLabel ? <Badge label={venue.categoryLabel} tone='gold' /> : null}
        </View>
      </View>
      {venue.vibe ? <Text style={styles.vibe}>{venue.vibe}</Text> : null}
      {venue.description ? <Text style={styles.body}>{venue.description}</Text> : null}
      <Line label='Adresse' value={venue.address} />
      {venue.onMap ? <Text style={styles.muted}>Repéré sur la carte TÉCAP.</Text> : null}
      <Line label='Horaires' value={venue.hours} />
      <Line label='Infos pratiques' value={venue.practicalInfo} />
      {venue.phone ? (
        <Pressable
          onPress={() => void Linking.openURL(`tel:${venue.phone.replace(/[^\d+]/g, '')}`)}
          accessibilityRole='link'
          accessibilityLabel={`Appeler ${venue.phone}`}
          style={styles.link}
        >
          <Text style={styles.linkText}>{venue.phone}</Text>
        </Pressable>
      ) : null}
      {venue.website && isHttpUrl(venue.website) ? (
        <Pressable
          onPress={() => void Linking.openURL(venue.website)}
          accessibilityRole='link'
          accessibilityLabel='Ouvrir le site'
          style={styles.link}
        >
          <Text style={styles.linkText}>{venue.website}</Text>
        </Pressable>
      ) : null}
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
  muted: { ...typography.caption, color: colors.muted },
  label: { ...typography.eyebrow, color: colors.gold },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { ...typography.body, color: colors.pinkLight, textDecorationLine: 'underline' },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: { width: 72, height: 72, borderRadius: radius.sm },
});
