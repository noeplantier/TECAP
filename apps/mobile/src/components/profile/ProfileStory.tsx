import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { StoryPhoto } from '../../lib/profileStory';
import { colors, radius } from '../../theme';
import { Tappable } from '../ui/Tappable';
import { PhotoViewer } from './PhotoViewer';

export type ProfileStoryProps = {
  name: string;
  age: number | null;
  city: string;
  distance?: string;
  status?: string;
  venue?: string;
  bio: string;
  occupation?: string;
  favoriteOuting?: string;
  interests: string[];
  favoritePlaces?: string[];
  photos: StoryPhoto[];
  /** Makes each favourite place a way to its page. */
  onOpenPlace?: (place: string) => void;
};

/**
 * A profile read as a story: photos, each with its own words, alternate with the information the
 * person chose to share. Empty fields are simply left out; nothing is filled in for them.
 */
export function ProfileStory({
  name,
  age,
  city,
  distance,
  status,
  venue,
  bio,
  occupation,
  favoriteOuting,
  interests,
  favoritePlaces = [],
  photos,
  onOpenPlace,
}: ProfileStoryProps) {
  const [first, ...rest] = photos;
  const [viewing, setViewing] = useState<number | null>(null);
  const blocks: React.ReactNode[] = [];

  if (bio || occupation || favoriteOuting)
    blocks.push(
      <View key='about' style={styles.card} testID='story-about'>
        <Text style={styles.heading}>À propos</Text>
        {bio ? <Text style={styles.bio}>{bio}</Text> : null}
        {occupation ? <Fact label='Dans la vie' value={occupation} /> : null}
        {favoriteOuting ? <Fact label='Sortie préférée' value={favoriteOuting} /> : null}
      </View>,
    );
  if (interests.length)
    blocks.push(
      <View key='interests' style={styles.card} testID='story-interests'>
        <Text style={styles.heading}>Centres d’intérêt</Text>
        <View style={styles.tags}>
          {interests.map((interest) => (
            <Text key={interest} style={styles.tag}>
              {interest}
            </Text>
          ))}
        </View>
      </View>,
    );
  if (favoritePlaces.length)
    blocks.push(
      <View key='places' style={styles.card} testID='story-places'>
        <Text style={styles.heading}>Lieux préférés</Text>
        {favoritePlaces.map((place) =>
          onOpenPlace ? (
            <Tappable
              key={place}
              onPress={() => onOpenPlace(place)}
              accessibilityLabel={`Voir le lieu ${place}`}
              style={styles.placeLink}
            >
              <Text style={styles.place}>⌖ {place} ›</Text>
            </Tappable>
          ) : (
            <Text key={place} style={styles.place}>
              ⌖ {place}
            </Text>
          ),
        )}
      </View>,
    );

  // Alternate: information, then a photo, so neither stacks up in a long run.
  const story: React.ReactNode[] = [];
  const others = rest.map((photo, index) => (
    <PhotoCard
      key={photo.url}
      photo={photo}
      name={name}
      index={index + 1}
      onOpen={() => setViewing(index + 1)}
    />
  ));
  for (let i = 0; i < Math.max(blocks.length, others.length); i += 1) {
    if (blocks[i]) story.push(blocks[i]);
    if (others[i]) story.push(others[i]);
  }

  return (
    <View style={styles.story}>
      <View>
        <Text style={styles.name}>
          {name}
          {age !== null ? `, ${age}` : ''}
        </Text>
        <Text style={styles.meta}>
          ⌖ {city}
          {distance ? ` · ${distance}` : ''}
        </Text>
      </View>
      {first ? (
        <PhotoCard photo={first} name={name} index={0} onOpen={() => setViewing(0)} />
      ) : (
        <View style={[styles.photo, styles.noPhoto]}>
          <Text style={styles.initial}>{(name || '?').slice(0, 1).toLocaleUpperCase('fr-FR')}</Text>
        </View>
      )}
      {status ? (
        <Tappable
          onPress={() => venue && onOpenPlace?.(venue)}
          disabled={!venue || !onOpenPlace}
          accessibilityLabel={venue ? `Voir le lieu ${venue}` : `Ce soir : ${status}`}
          style={styles.status}
        >
          <Text style={styles.statusText}>● Ce soir · {status}</Text>
          {venue ? (
            <Text style={styles.statusMeta}>
              {venue}
              {onOpenPlace ? '  ›' : ''}
            </Text>
          ) : null}
        </Tappable>
      ) : null}
      {story}
      <PhotoViewer
        photos={photos}
        index={viewing}
        name={name}
        onChange={setViewing}
        onClose={() => setViewing(null)}
      />
    </View>
  );
}

function PhotoCard({
  photo,
  name,
  index,
  onOpen,
}: {
  photo: StoryPhoto;
  name: string;
  index: number;
  onOpen: () => void;
}) {
  return (
    <Tappable
      onPress={onOpen}
      accessibilityLabel={`Agrandir la photo ${index + 1} de ${name}`}
      style={styles.photoCard}
      testID={`story-photo-${index}`}
    >
      <Image
        source={{ uri: photo.url }}
        style={styles.photo}
        resizeMode='cover'
        accessibilityLabel={photo.caption || `Photo ${index + 1} de ${name}`}
      />
      {photo.caption ? <Text style={styles.caption}>{photo.caption}</Text> : null}
    </Tappable>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  story: { gap: 12 },
  name: { color: colors.text, fontSize: 30, fontWeight: '700' },
  meta: { color: colors.mutedStrong, fontSize: 14, marginTop: 4 },
  photoCard: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  photo: { width: '100%', aspectRatio: 4 / 5 },
  noPhoto: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.lg,
  },
  initial: { color: colors.mutedStrong, fontSize: 96, fontWeight: '700' },
  caption: { color: colors.text, fontSize: 16, lineHeight: 22, padding: 14 },
  status: {
    backgroundColor: colors.pinkWash,
    borderColor: colors.pinkSoft,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 13,
  },
  statusText: { color: colors.pinkLight, fontSize: 14, fontWeight: '600' },
  statusMeta: { color: colors.mutedStrong, fontSize: 13, marginTop: 4 },
  card: {
    gap: 10,
    padding: 16,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  heading: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  bio: { color: colors.text, fontSize: 17, lineHeight: 24 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  factLabel: { color: colors.muted, fontSize: 14 },
  factValue: { color: colors.text, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: {
    color: colors.text,
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    overflow: 'hidden',
  },
  place: { color: colors.text, fontSize: 16, fontWeight: '700' },
  placeLink: { minHeight: 44, justifyContent: 'center' },
});
