import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { describeError } from '../services/errors';
import { colors, glow, radius, spacing, typography } from '../theme';
import { PrimaryButton } from './ui/Button';

type ActionProps = { label: string; onPress: () => void };

/** The shop's square icon tile with its halo, then title, explanation and one action. */
function StateCard({
  icon,
  title,
  body,
  action,
  alert = false,
}: {
  icon: string;
  title: string;
  body?: string;
  action?: ActionProps;
  alert?: boolean;
}) {
  return (
    <View
      style={styles.card}
      accessibilityRole={alert ? 'alert' : undefined}
      accessibilityLiveRegion={alert ? 'polite' : undefined}
    >
      <View style={styles.iconTile}>
        <Text style={styles.icon}>{icon}</Text>
      </View>
      <Text style={styles.title}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {action ? (
        <PrimaryButton label={action.label} onPress={action.onPress} style={styles.action} />
      ) : null}
    </View>
  );
}

export function LoadingState({ label = 'Chargement…' }: { label?: string }) {
  return (
    <View style={styles.box} accessibilityRole='progressbar' accessibilityLabel={label}>
      <ActivityIndicator size='large' color={colors.pink} />
      <Text style={styles.title}>{label}</Text>
    </View>
  );
}

/** Shows an honest message for the error and, when it can help, a retry button. */
export function ErrorState({
  error,
  title = 'Impossible de charger',
  onRetry,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
}) {
  const described = describeError(error);
  return (
    <StateCard
      alert
      icon='!'
      title={title}
      body={described.message}
      action={onRetry && described.retryable ? { label: 'Réessayer', onPress: onRetry } : undefined}
    />
  );
}

export function EmptyState({
  icon = '⌁',
  title,
  body,
  action,
}: {
  icon?: string;
  title: string;
  body?: string;
  action?: ActionProps;
}) {
  return <StateCard icon={icon} title={title} body={body} action={action} />;
}

type QueryLike = {
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
};

/**
 * Renders loading, error (with retry) or empty instead of `children`. Stale data wins over a
 * background error: when there is something to show, `children` is rendered.
 */
export function QueryBoundary({
  query,
  hasData,
  loadingLabel,
  errorTitle,
  empty,
  children,
}: {
  query: QueryLike;
  hasData: boolean;
  loadingLabel?: string;
  errorTitle?: string;
  empty?: { icon?: string; title: string; body?: string; action?: ActionProps };
  children: ReactNode;
}) {
  if (hasData) return <>{children}</>;
  if (query.isLoading) return <LoadingState label={loadingLabel} />;
  if (query.isError)
    return (
      <ErrorState
        error={query.error}
        title={errorTitle}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  if (empty) return <EmptyState {...empty} />;
  return <>{children}</>;
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl },
  card: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    marginVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  iconTile: {
    width: 48,
    height: 48,
    borderRadius: radius.icon,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
    ...glow.pink,
  },
  icon: { color: colors.pinkLight, fontSize: 24, fontWeight: '900' },
  title: { ...typography.cardTitle, color: colors.text, textAlign: 'center' },
  body: { ...typography.body, color: colors.mutedStrong, textAlign: 'center' },
  action: { alignSelf: 'stretch', marginTop: spacing.xs },
});
