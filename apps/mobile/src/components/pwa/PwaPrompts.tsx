import { useContext, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { applyUpdate, getPwaState, promptInstall, subscribePwa } from '../../lib/pwa';
import { colors, radius, spacing, typography } from '../../theme';
import { Card, PrimaryButton, SecondaryButton } from '../ui';

export const usePwaState = () => useSyncExternalStore(subscribePwa, getPwaState, getPwaState);

/**
 * Add TÉCAP to the home screen. Shown only where it can work: the browser offered its prompt, or
 * this is an iPhone/iPad where the Share menu is the only way. Never shown once installed, and
 * never on the native apps.
 */
export function InstallCard({ testID = 'install-card' }: { testID?: string }) {
  const pwa = usePwaState();
  if (Platform.OS !== 'web' || pwa.standalone) return null;
  if (!pwa.canInstall && !pwa.ios) return null;
  return (
    <Card tone='gold' testID={testID}>
      <Text style={styles.title}>Ajoute TÉCAP à ton écran d’accueil</Text>
      {pwa.canInstall ? (
        <>
          <Text style={styles.copy}>
            Un accès direct, en plein écran, comme une application. Ça ne prend qu’un instant.
          </Text>
          <PrimaryButton
            label='Installer TÉCAP'
            onPress={() => void promptInstall()}
            testID='install-button'
          />
        </>
      ) : (
        <View style={styles.steps} testID='install-ios-guide'>
          <Text style={styles.copy}>Sur iPhone et iPad, depuis Safari :</Text>
          <Text style={styles.copy}>1. Touche le bouton Partager (le carré avec une flèche).</Text>
          <Text style={styles.copy}>2. Choisis « Sur l’écran d’accueil ».</Text>
          <Text style={styles.copy}>3. Touche « Ajouter ».</Text>
        </View>
      )}
    </Card>
  );
}

/**
 * A new version is installed: say so, and let the person switch when it suits them. It takes its
 * own place in the page, so it never covers the tab bar, a message field or a button.
 * `atScreenEdge` is for screens without a tab bar, where it must clear the phone's home indicator.
 */
export function UpdateNotice({ atScreenEdge = false }: { atScreenEdge?: boolean }) {
  const pwa = usePwaState();
  const insets = useContext(SafeAreaInsetsContext);
  if (Platform.OS !== 'web' || !pwa.updateReady) return null;
  return (
    <View
      style={[styles.notice, atScreenEdge && { marginBottom: Math.max(insets?.bottom ?? 0, 8) }]}
      accessibilityLiveRegion='polite'
      testID='update-notice'
    >
      <Text style={styles.noticeText}>Une nouvelle version de TÉCAP est disponible.</Text>
      <SecondaryButton label='Mettre à jour' onPress={applyUpdate} testID='update-button' />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.cardTitle, color: colors.text },
  copy: { ...typography.body, color: colors.mutedStrong },
  steps: { gap: spacing.xs },
  notice: {
    marginHorizontal: spacing.md,
    marginVertical: spacing.sm,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineBright,
    backgroundColor: colors.surfaceStrong,
  },
  noticeText: { ...typography.body, color: colors.text },
});
