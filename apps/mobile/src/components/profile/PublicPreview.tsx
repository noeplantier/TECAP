import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { colors, radius, spacing } from '../../theme';

/** "As others see me": the same fields other people get, and nothing more. */
export function PublicPreview({
  visible,
  onClose,
  name,
  age,
  city,
  bio,
  mainPhotoUrl,
  galleryUrls,
  statusText,
  hidden,
}: {
  visible: boolean;
  onClose: () => void;
  name: string;
  age: number | null;
  city: string;
  bio: string;
  mainPhotoUrl?: string;
  galleryUrls: string[];
  statusText?: string;
  /** True when the profile is hidden from Découvrir: nobody sees it right now. */
  hidden: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const others = galleryUrls.filter((url) => url !== mainPhotoUrl);
  return (
    <Modal
      visible={visible}
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      <View style={styles.page}>
        <View style={styles.bar}>
          <Text style={styles.barTitle}>Aperçu de ton profil</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole='button'
            accessibilityLabel='Fermer l’aperçu'
            style={styles.close}
          >
            <Text style={styles.closeText}>Fermer</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} testID='public-preview'>
          {hidden ? (
            <Text style={styles.hidden}>
              Ton profil est masqué de Découvrir : personne ne le voit pour l’instant, sauf tes
              matchs.
            </Text>
          ) : null}
          {mainPhotoUrl ? (
            <Image source={{ uri: mainPhotoUrl }} style={styles.hero} resizeMode='cover' />
          ) : (
            <View style={[styles.hero, styles.heroFallback]}>
              <Text style={styles.heroInitial}>{(name || '?').slice(0, 1).toUpperCase()}</Text>
            </View>
          )}
          <Text style={styles.name}>
            {name || 'Ton prénom'}
            {age !== null ? `, ${age}` : ''}
          </Text>
          <Text style={styles.city}>⌖ {city || 'Zone à renseigner'}</Text>
          {statusText ? (
            <View style={styles.status}>
              <Text style={styles.statusText}>● Ce soir · {statusText}</Text>
            </View>
          ) : null}
          {bio ? (
            <Text style={styles.bio}>{bio}</Text>
          ) : (
            <Text style={styles.noBio}>Pas encore de présentation.</Text>
          )}
          {others.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.strip}
            >
              {others.map((url) => (
                <Image key={url} source={{ uri: url }} style={styles.thumb} resizeMode='cover' />
              ))}
            </ScrollView>
          ) : null}
          <Text style={styles.note}>
            Les autres voient ton prénom, ton âge, ta ville, ta présentation, tes photos et ton
            statut du soir s’il est partagé. Jamais ta date de naissance, ton email ni ta position.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: 28,
    paddingBottom: 8,
  },
  barTitle: { color: colors.text, fontSize: 18, fontWeight: '900' },
  close: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  closeText: { color: colors.pinkLight, fontWeight: '800', fontSize: 15 },
  content: { padding: spacing.lg, paddingBottom: 40 },
  hidden: { color: colors.goldLight, fontSize: 14, lineHeight: 20, marginBottom: 12 },
  hero: { width: '100%', aspectRatio: 4 / 5, borderRadius: radius.lg },
  heroFallback: {
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInitial: { color: colors.mutedStrong, fontSize: 96, fontWeight: '900' },
  name: { color: colors.text, fontSize: 28, fontWeight: '900', marginTop: 14 },
  city: { color: colors.mutedStrong, fontSize: 15, marginTop: 4 },
  status: {
    backgroundColor: colors.pinkWash,
    borderColor: colors.pinkSoft,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    marginTop: 12,
  },
  statusText: { color: colors.pinkLight, fontSize: 14, fontWeight: '800' },
  bio: { color: colors.text, fontSize: 16, lineHeight: 23, marginTop: 14 },
  noBio: { color: colors.muted, fontSize: 15, marginTop: 14 },
  strip: { gap: 10, marginTop: 16 },
  thumb: { width: 110, height: 138, borderRadius: radius.md },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 20 },
});
