import { Image, Modal, StyleSheet, Text, View } from 'react-native';
import type { StoryPhoto } from '../../lib/profileStory';
import { background, colors, spacing } from '../../theme';
import { Tappable } from '../ui/Tappable';

/** A photo in full, with arrows to the others. `index` null means closed. */
export function PhotoViewer({
  photos,
  index,
  name,
  onChange,
  onClose,
}: {
  photos: StoryPhoto[];
  index: number | null;
  name: string;
  onChange: (index: number) => void;
  onClose: () => void;
}) {
  const photo = index === null ? undefined : photos[index];
  if (index === null || !photo) return null;
  return (
    <Modal visible transparent animationType='fade' onRequestClose={onClose}>
      <View style={styles.viewer} testID='photo-viewer'>
        <Image
          source={{ uri: photo.url }}
          style={styles.image}
          resizeMode='contain'
          accessibilityLabel={photo.caption || `Photo ${index + 1} de ${name}`}
        />
        {photo.caption ? <Text style={styles.caption}>{photo.caption}</Text> : null}
        <View style={styles.bar}>
          <Tappable
            onPress={() => onChange(index - 1)}
            disabled={index === 0}
            accessibilityLabel='Photo précédente'
            style={[styles.button, index === 0 && styles.off]}
          >
            <Text style={styles.buttonText}>‹</Text>
          </Tappable>
          <Tappable onPress={onClose} accessibilityLabel='Fermer la photo' style={styles.close}>
            <Text style={styles.closeText}>
              Fermer · {index + 1}/{photos.length}
            </Text>
          </Tappable>
          <Tappable
            onPress={() => onChange(index + 1)}
            disabled={index === photos.length - 1}
            accessibilityLabel='Photo suivante'
            style={[styles.button, index === photos.length - 1 && styles.off]}
          >
            <Text style={styles.buttonText}>›</Text>
          </Tappable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: background.base, justifyContent: 'center' },
  image: { flex: 1, width: '100%' },
  caption: { color: colors.text, fontSize: 15, textAlign: 'center', padding: spacing.md },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
  },
  button: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.goldEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.3 },
  buttonText: { color: colors.gold, fontSize: 28, lineHeight: 32 },
  close: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg },
  closeText: { color: colors.text, fontSize: 14, fontWeight: '700' },
});
