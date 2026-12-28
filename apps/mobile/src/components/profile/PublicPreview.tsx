import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { colors, spacing } from '../../theme';
import { ProfileStory, type ProfileStoryProps } from './ProfileStory';

/** "As others see me": the same fields other people get, and nothing more. */
export function PublicPreview({
  visible,
  onClose,
  hidden,
  ...profile
}: Omit<ProfileStoryProps, 'distance' | 'venue'> & {
  visible: boolean;
  onClose: () => void;
  /** True when the profile is hidden from the people lists: nobody sees it right now. */
  hidden: boolean;
}) {
  const reduceMotion = useReducedMotion();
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
              Ton profil est masqué des rencontres : personne ne le voit pour l’instant, sauf tes
              matchs.
            </Text>
          ) : null}
          <ProfileStory
            {...profile}
            name={profile.name || 'Ton prénom'}
            city={profile.city || 'Zone à renseigner'}
          />
          {!profile.bio ? <Text style={styles.noBio}>Pas encore de présentation.</Text> : null}
          <Text style={styles.note}>
            Les autres voient ton prénom, ton âge, ta ville, ta présentation, tes photos et leurs
            légendes, les informations que tu as remplies et ton statut du soir s’il est partagé.
            Jamais ta date de naissance, ton email ni ta position.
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
  barTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  close: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  closeText: { color: colors.pinkLight, fontWeight: '600', fontSize: 15 },
  content: { padding: spacing.lg, paddingBottom: 40 },
  hidden: { color: colors.goldLight, fontSize: 14, lineHeight: 20, marginBottom: 12 },
  noBio: { color: colors.muted, fontSize: 15, marginTop: 14 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 20 },
});
