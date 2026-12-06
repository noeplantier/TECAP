import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { EmptyState, ErrorState, LoadingState, ScreenHeader } from '../ui';
import { useIsAdmin } from '../../hooks';
import { colors, spacing } from '../../theme';

export type AdminNavigation = { navigate?: (screen: string) => void; goBack?: () => void };

/**
 * Frame of every TÉCAP admin screen. The check is only there to explain; the database is what
 * refuses a non-admin, whatever this screen shows.
 */
export function AdminGate({
  navigation,
  title,
  subtitle,
  children,
}: {
  navigation?: AdminNavigation;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const admin = useIsAdmin();
  const back = () =>
    navigation?.goBack ? navigation.goBack() : navigation?.navigate?.('MainTabs');
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps='handled'
    >
      <View style={styles.column}>
        <ScreenHeader kicker='TÉCAP PRO · ADMIN' title={title} subtitle={subtitle} onBack={back} />
        {admin.isLoading ? (
          <LoadingState label='Vérification de ton accès…' />
        ) : admin.isError ? (
          <ErrorState
            error={admin.error}
            title='Accès indisponible'
            onRetry={() => void admin.refetch()}
          />
        ) : admin.data !== true ? (
          <EmptyState
            icon='✦'
            title='Réservé à l’équipe TÉCAP'
            body='Cet espace est réservé aux administrateurs de TÉCAP.'
          />
        ) : (
          children
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  page: { flexGrow: 1, padding: spacing.lg, paddingBottom: 60 },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: spacing.md },
});
