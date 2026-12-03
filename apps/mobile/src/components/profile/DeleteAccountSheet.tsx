import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { colors, radius, spacing } from '../../theme';

export const DELETE_CONFIRMATION_WORD = 'SUPPRIMER';

/**
 * Irreversible account deletion. The person must type the word to enable the button; a failure
 * is reported as it is (the account may still exist) and can be retried.
 */
export function DeleteAccountSheet({
  visible,
  demo,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  demo: boolean;
  onClose: () => void;
  /** Must resolve only once the account is really deleted. */
  onConfirm: () => Promise<void>;
}) {
  const reduceMotion = useReducedMotion();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim().toLocaleUpperCase('fr-FR') === DELETE_CONFIRMATION_WORD;

  useEffect(() => {
    if (visible) {
      setTyped('');
      setError(null);
    }
  }, [visible]);

  const confirm = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'La suppression a échoué.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={busy ? undefined : onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps='handled' contentContainerStyle={styles.content}>
            <Text style={styles.title}>Supprimer mon compte</Text>
            <Text style={styles.body}>
              C’est définitif et immédiat. Seront supprimés : ton profil, tes photos, tes matchs,
              tes messages, tes invitations, ton statut, ta position et tes appareils de
              notification. Les autres personnes ne verront plus ta conversation.
            </Text>
            {demo ? (
              <Text style={styles.demo}>
                Mode démo : cela efface seulement les données de démonstration de cet appareil.
              </Text>
            ) : null}
            <Text style={styles.label}>Pour confirmer, écris {DELETE_CONFIRMATION_WORD}</Text>
            <TextInput
              value={typed}
              onChangeText={setTyped}
              editable={!busy}
              autoCapitalize='characters'
              autoCorrect={false}
              placeholder={DELETE_CONFIRMATION_WORD}
              placeholderTextColor={colors.muted}
              style={styles.input}
              accessibilityLabel={`Écris ${DELETE_CONFIRMATION_WORD} pour confirmer`}
            />
            {error ? (
              <Text style={styles.error} accessibilityRole='alert'>
                {error}
              </Text>
            ) : null}
            <Pressable
              onPress={() => void confirm()}
              disabled={!ready || busy}
              accessibilityRole='button'
              accessibilityState={{ disabled: !ready || busy }}
              style={[styles.delete, (!ready || busy) && styles.disabled]}
            >
              <Text style={styles.deleteText}>
                {busy
                  ? 'Suppression…'
                  : error
                    ? 'Réessayer la suppression'
                    : 'Supprimer définitivement'}
              </Text>
            </Pressable>
            <Pressable
              onPress={onClose}
              disabled={busy}
              accessibilityRole='button'
              style={styles.cancel}
            >
              <Text style={styles.cancelText}>Garder mon compte</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrimStrong },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.surfaceStrong,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  content: { padding: spacing.lg, paddingBottom: spacing.xl, gap: 10 },
  title: { color: colors.text, fontSize: 22, fontWeight: '900' },
  body: { color: colors.mutedStrong, fontSize: 15, lineHeight: 22 },
  demo: { color: colors.goldLight, fontSize: 13 },
  label: { color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 4 },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontSize: 16,
    letterSpacing: 1.5,
  },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  delete: {
    minHeight: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  // Dark text: white on this red would only reach 3.1:1.
  deleteText: { color: colors.canvas, fontWeight: '900', fontSize: 16 },
  disabled: { opacity: 0.4 },
  cancel: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.text, fontWeight: '700', fontSize: 15 },
});
