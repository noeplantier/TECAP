import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';

export type ManagedPhoto = { path: string; url?: string; isMain: boolean; caption?: string };

/**
 * The photo gallery: the main photo (shown first on the people tiles and in chats) and up to six photos
 * in all. Each change is confirmed by the server before it shows as done; a failure is reported
 * on the spot and the previous state stays.
 */
export function PhotoManager({
  photos,
  maxPhotos,
  busy,
  feedback,
  onAdd,
  onMakeMain,
  onRemove,
}: {
  photos: ManagedPhoto[];
  maxPhotos: number;
  busy: boolean;
  feedback: { kind: 'success' | 'error'; text: string } | null;
  onAdd: () => void;
  onMakeMain: (path: string) => void;
  onRemove: (path: string) => void;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  return (
    <View style={styles.box} testID='photo-manager'>
      <View style={styles.grid}>
        {photos.map((photo) => (
          <View key={photo.path} style={styles.cell}>
            <View style={styles.frame}>
              {photo.url ? (
                <Image
                  source={{ uri: photo.url }}
                  style={styles.image}
                  resizeMode='cover'
                  accessibilityLabel={photo.isMain ? 'Photo principale' : 'Photo de la galerie'}
                />
              ) : (
                <View style={[styles.image, styles.noImage]}>
                  <Text style={styles.noImageText}>Photo indisponible</Text>
                </View>
              )}
              {photo.isMain ? (
                <View style={styles.mainBadge}>
                  <Text style={styles.mainBadgeText}>Principale</Text>
                </View>
              ) : null}
            </View>
            {confirming === photo.path ? (
              <>
                <Pressable
                  onPress={() => {
                    setConfirming(null);
                    onRemove(photo.path);
                  }}
                  disabled={busy}
                  accessibilityRole='button'
                  accessibilityLabel='Confirmer la suppression de cette photo'
                  style={styles.cellButton}
                >
                  <Text style={styles.danger}>Confirmer</Text>
                </Pressable>
                <Pressable
                  onPress={() => setConfirming(null)}
                  accessibilityRole='button'
                  style={styles.cellButton}
                >
                  <Text style={styles.muted}>Annuler</Text>
                </Pressable>
              </>
            ) : (
              <>
                {!photo.isMain ? (
                  <Pressable
                    onPress={() => onMakeMain(photo.path)}
                    disabled={busy}
                    accessibilityRole='button'
                    accessibilityLabel='Définir comme photo principale'
                    style={styles.cellButton}
                  >
                    <Text style={styles.link}>Principale</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => setConfirming(photo.path)}
                  disabled={busy}
                  accessibilityRole='button'
                  accessibilityLabel='Supprimer cette photo'
                  style={styles.cellButton}
                >
                  <Text style={styles.muted}>Supprimer</Text>
                </Pressable>
              </>
            )}
          </View>
        ))}
        {photos.length < maxPhotos ? (
          <View style={styles.cell}>
            <Pressable
              onPress={onAdd}
              disabled={busy}
              accessibilityRole='button'
              accessibilityLabel='Ajouter une photo'
              style={[styles.frame, styles.addFrame, busy && styles.disabled]}
            >
              <Text style={styles.plus}>{busy ? '…' : '+'}</Text>
              <Text style={styles.addText}>{busy ? 'Envoi…' : 'Ajouter'}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      <Text style={styles.hint}>
        {photos.length} / {maxPhotos} photos · JPG, PNG ou WebP, 8 Mo maximum. Tes photos sont
        privées : seules les personnes de ta zone ou tes matchs les voient.
      </Text>
      {feedback ? (
        <Text
          style={[styles.feedback, feedback.kind === 'error' && styles.feedbackError]}
          accessibilityLiveRegion='polite'
          accessibilityRole={feedback.kind === 'error' ? 'alert' : undefined}
        >
          {feedback.text}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '30.5%', minWidth: 92 },
  frame: {
    aspectRatio: 4 / 5,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.line,
  },
  image: { width: '100%', height: '100%' },
  noImage: { alignItems: 'center', justifyContent: 'center', padding: 6 },
  noImageText: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  mainBadge: {
    position: 'absolute',
    left: 6,
    top: 6,
    backgroundColor: colors.overlay,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  mainBadgeText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  addFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    borderStyle: 'dashed',
    borderColor: colors.pink,
  },
  disabled: { opacity: 0.6 },
  plus: { color: colors.pinkLight, fontSize: 30, fontWeight: '300' },
  addText: { color: colors.mutedStrong, fontSize: 13, fontWeight: '700' },
  cellButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  link: { color: colors.pinkLight, fontSize: 13, fontWeight: '600' },
  muted: { color: colors.mutedStrong, fontSize: 13, fontWeight: '700' },
  danger: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  feedback: { color: colors.green, fontSize: 14, lineHeight: 20 },
  feedbackError: { color: colors.danger },
});
