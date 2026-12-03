import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CAPTION_MAX } from '../../lib/profileFields';
import { colors, radius } from '../../theme';

export type CaptionPhoto = { path: string; url?: string; caption: string };

/** A few words under each photo. Each caption is saved on its own, only once confirmed. */
export function PhotoCaptions({
  photos,
  onSave,
}: {
  photos: CaptionPhoto[];
  /** Must resolve only once the caption is really saved, and reject otherwise. */
  onSave: (path: string, caption: string) => Promise<void>;
}) {
  if (!photos.length) return null;
  return (
    <View style={styles.list} testID='photo-captions'>
      <Text style={styles.title}>Une légende par photo</Text>
      {photos.map((photo, index) => (
        <Row key={photo.path} photo={photo} index={index} onSave={onSave} />
      ))}
    </View>
  );
}

function Row({
  photo,
  index,
  onSave,
}: {
  photo: CaptionPhoto;
  index: number;
  onSave: (path: string, caption: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = draft ?? photo.caption;
  const dirty = draft !== null && draft.trim() !== photo.caption;

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(photo.path, text.trim());
      setDraft(null);
    } catch (failure) {
      // The typed text stays so it can be sent again.
      setError(failure instanceof Error ? failure.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.row}>
      {photo.url ? (
        <Image source={{ uri: photo.url }} style={styles.thumb} resizeMode='cover' />
      ) : (
        <View style={[styles.thumb, styles.noThumb]} />
      )}
      <View style={styles.copy}>
        <TextInput
          value={text}
          onChangeText={(next) => {
            setError(null);
            setDraft(next);
          }}
          editable={!saving}
          multiline
          maxLength={CAPTION_MAX}
          placeholder='Dis quelque chose sur cette photo'
          placeholderTextColor={colors.muted}
          accessibilityLabel={`Légende de la photo ${index + 1}`}
          style={styles.input}
        />
        {error ? (
          <Text style={styles.error} accessibilityRole='alert'>
            {error}
          </Text>
        ) : null}
        {dirty ? (
          <Pressable
            onPress={() => void save()}
            disabled={saving}
            accessibilityRole='button'
            accessibilityLabel={`Enregistrer la légende de la photo ${index + 1}`}
            style={styles.save}
          >
            <Text style={styles.saveText}>
              {saving ? 'Enregistrement…' : error ? 'Réessayer' : 'Enregistrer la légende'}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 6 },
  title: { color: colors.text, fontSize: 15, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  thumb: { width: 64, height: 80, borderRadius: radius.sm },
  noThumb: { backgroundColor: colors.surfaceSoft },
  copy: { flex: 1, gap: 4 },
  input: {
    minHeight: 80,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 12,
    paddingTop: 10,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  save: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  saveText: { color: colors.pinkLight, fontSize: 14, fontWeight: '800' },
});
