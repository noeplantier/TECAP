import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ErrorState, LoadingState } from '../StateViews';
import { useBlockedProfiles, useUnblockProfile } from '../../hooks';
import { demoProfiles } from '../../lib/demo';
import { isBackendEnabled } from '../../lib/runtime';
import { describeError } from '../../services';
import { useAppStore } from '../../state/useAppStore';
import { colors, radius } from '../../theme';

type Row = { id: string; name: string; since?: string };

/** The people the person blocked, with a way to undo each block. */
export function BlockedPeople() {
  const blocked = useBlockedProfiles();
  const unblock = useUnblockProfile();
  const localIds = useAppStore((state) => state.blockedProfileIds);
  const localUnblock = useAppStore((state) => state.unblockProfile);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const rows: Row[] = isBackendEnabled
    ? (blocked.data ?? []).map((item) => ({
        id: item.profileId,
        name: item.firstName,
        since: new Date(item.blockedAt).toLocaleDateString('fr-FR'),
      }))
    : localIds.map((id) => ({
        id,
        name: demoProfiles.find((profile) => profile.id === id)?.name ?? 'Profil de démo',
      }));

  const undo = async (id: string) => {
    if (pendingId) return;
    setPendingId(id);
    setError(null);
    try {
      if (isBackendEnabled) await unblock.mutateAsync(id);
      else localUnblock(id);
    } catch (failure) {
      setError(`${describeError(failure).message} La personne est toujours bloquée.`);
    } finally {
      setPendingId(null);
    }
  };

  if (isBackendEnabled && blocked.isLoading) return <LoadingState label='Chargement…' />;
  if (isBackendEnabled && blocked.isError && !blocked.data)
    return (
      <ErrorState
        error={blocked.error}
        title='Liste indisponible'
        onRetry={() => void blocked.refetch()}
      />
    );

  return (
    <View style={styles.box} testID='blocked-people'>
      <Text style={styles.title}>Personnes bloquées</Text>
      {rows.length === 0 ? (
        <Text style={styles.empty}>Tu n’as bloqué personne.</Text>
      ) : (
        rows.map((row) => (
          <View key={row.id} style={styles.row}>
            <View style={styles.copy}>
              <Text style={styles.name}>{row.name}</Text>
              {row.since ? <Text style={styles.since}>Bloqué·e le {row.since}</Text> : null}
            </View>
            <Pressable
              onPress={() => void undo(row.id)}
              disabled={pendingId !== null}
              accessibilityRole='button'
              accessibilityLabel={`Débloquer ${row.name}`}
              style={[styles.button, pendingId === row.id && styles.disabled]}
            >
              <Text style={styles.buttonText}>{pendingId === row.id ? '…' : 'Débloquer'}</Text>
            </Pressable>
          </View>
        ))
      )}
      {error ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  empty: { color: colors.mutedStrong, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  copy: { flex: 1 },
  name: { color: colors.text, fontSize: 15, fontWeight: '700' },
  since: { color: colors.muted, fontSize: 12, marginTop: 2 },
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineBright,
    justifyContent: 'center',
  },
  buttonText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.5 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18 },
});
