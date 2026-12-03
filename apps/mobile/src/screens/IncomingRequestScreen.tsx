import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { EmptyState } from '../components/StateViews';
import { goToMessages } from '../navigation/routes';
import { colors, spacing } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };

/**
 * Invitations arrive inside the conversation, where they can be answered. This route only sends
 * people there: it never shows a made-up request, sender or presence.
 */
export function IncomingRequestScreen({ navigation }: { navigation: Navigation }) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={() => goToMessages(navigation)}
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.back}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <BrandLogo size='small' />
        <View style={styles.back} />
      </View>
      <EmptyState
        icon='✦'
        title='Tes invitations sont dans tes conversations'
        body='Quand quelqu’un te propose de vous capter, la carte apparaît dans votre conversation, avec les boutons pour répondre.'
        action={{ label: 'Voir mes messages', onPress: () => goToMessages(navigation) }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas, padding: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.text, fontSize: 32 },
});
