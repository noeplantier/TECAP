import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { describeError } from '../services/errors';
import { colors, radius, spacing } from '../theme';

type ActionProps = { label: string; onPress: () => void };

function ActionButton({ label, onPress }: ActionProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole='button'
      accessibilityLabel={label}
      style={styles.action}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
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
    <View style={styles.box} accessibilityRole='alert' accessibilityLiveRegion='polite'>
      <Text style={styles.icon}>!</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{described.message}</Text>
      {onRetry && described.retryable ? <ActionButton label='Réessayer' onPress={onRetry} /> : null}
    </View>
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
  return (
    <View style={styles.box}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={styles.title}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {action ? <ActionButton label={action.label} onPress={action.onPress} /> : null}
    </View>
  );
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
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  icon: { color: colors.pinkLight, fontSize: 28, fontWeight: '900' },
  title: { color: colors.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  body: { color: colors.mutedStrong, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  action: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  actionText: { color: colors.text, fontSize: 15, fontWeight: '800' },
});
