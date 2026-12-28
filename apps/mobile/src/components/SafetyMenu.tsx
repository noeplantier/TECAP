import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useBlockProfile, useReportProfile } from '../hooks';
import { REPORT_REASONS } from '../lib/safety';
import { isBackendEnabled } from '../lib/runtime';
import { describeError, type ReportReason } from '../services';
import { useAppStore } from '../state/useAppStore';
import { colors, radius, spacing } from '../theme';

type Step = 'menu' | 'report' | 'confirmBlock' | 'reported';

/**
 * Report and block, reachable in two taps from a conversation or a profile. Blocking is applied
 * by the server (the person disappears from discovery, matches, messages and photos, both
 * ways). Nothing is reported as done unless the server confirmed it; in demo mode nothing is
 * sent, and the screen says so.
 */
export function SafetyMenu({
  visible,
  profileId,
  profileName,
  onClose,
  onBlocked,
}: {
  visible: boolean;
  profileId: string;
  profileName: string;
  onClose: () => void;
  onBlocked?: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState<Step>('menu');
  const [error, setError] = useState<string | null>(null);
  const block = useBlockProfile();
  const report = useReportProfile();
  const localBlock = useAppStore((state) => state.blockProfile);

  useEffect(() => {
    if (visible) {
      setStep('menu');
      setError(null);
    }
  }, [visible]);

  const confirmBlock = async () => {
    setError(null);
    try {
      if (isBackendEnabled) await block.mutateAsync(profileId);
      else localBlock(profileId);
      onClose();
      onBlocked?.();
    } catch (failure) {
      setError(`${describeError(failure).message} ${profileName} n’a pas été bloqué·e.`);
    }
  };

  const sendReport = async (reason: ReportReason) => {
    setError(null);
    try {
      if (isBackendEnabled) await report.mutateAsync({ targetId: profileId, reason });
      setStep('reported');
    } catch (failure) {
      setError(`${describeError(failure).message} Le signalement n’a pas été envoyé.`);
    }
  };

  const busy = block.isPending || report.isPending;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole='button'
          accessibilityLabel='Fermer'
        />
        <View style={styles.sheet} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps='handled' contentContainerStyle={styles.content}>
            {step === 'menu' ? (
              <>
                <Text style={styles.title}>{profileName}</Text>
                <Option label='Signaler' onPress={() => setStep('report')} />
                <Option
                  label={`Bloquer ${profileName}`}
                  destructive
                  onPress={() => setStep('confirmBlock')}
                />
                <Option label='Annuler' muted onPress={onClose} />
              </>
            ) : null}

            {step === 'report' ? (
              <>
                <Text style={styles.title}>Pourquoi signaler ?</Text>
                {!isBackendEnabled ? (
                  <Text style={styles.demo}>Mode démo : aucun signalement n’est envoyé.</Text>
                ) : null}
                {REPORT_REASONS.map((reason) => (
                  <Option
                    key={reason.id}
                    label={reason.label}
                    disabled={busy}
                    onPress={() => void sendReport(reason.id)}
                  />
                ))}
                <Option label='Retour' muted onPress={() => setStep('menu')} />
              </>
            ) : null}

            {step === 'confirmBlock' ? (
              <>
                <Text style={styles.title}>Bloquer {profileName} ?</Text>
                <Text style={styles.body}>
                  Cette personne disparaît des rencontres, de tes messages, de tes statuts et de tes
                  photos, et toi des siens. Elle n’est pas prévenue. Tu peux aussi la signaler.
                </Text>
                {!isBackendEnabled ? (
                  <Text style={styles.demo}>
                    Mode démo : le blocage reste sur cet appareil et n’est pas envoyé à un serveur.
                  </Text>
                ) : null}
                <Option
                  label={busy ? 'Blocage…' : `Bloquer ${profileName}`}
                  destructive
                  disabled={busy}
                  onPress={() => void confirmBlock()}
                />
                <Option label='Annuler' muted onPress={() => setStep('menu')} />
              </>
            ) : null}

            {step === 'reported' ? (
              <>
                <Text style={styles.title}>Merci, c’est noté</Text>
                <Text style={styles.body}>
                  {isBackendEnabled
                    ? 'Notre équipe va examiner ce signalement. Il n’est visible que de toi et de la modération.'
                    : 'Mode démo : rien n’a été envoyé.'}
                </Text>
                <Option
                  label={`Bloquer aussi ${profileName}`}
                  destructive
                  onPress={() => setStep('confirmBlock')}
                />
                <Option label='Fermer' muted onPress={onClose} />
              </>
            ) : null}

            {error ? (
              <Text style={styles.error} accessibilityRole='alert'>
                {error}
              </Text>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Option({
  label,
  onPress,
  destructive,
  muted,
  disabled,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  muted?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole='button'
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={[styles.option, disabled && styles.disabled]}
    >
      <Text
        style={[styles.optionText, destructive && styles.destructive, muted && styles.mutedText]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrimStrong },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.surfaceStrong,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  content: { padding: spacing.lg, paddingBottom: spacing.xl, gap: 4 },
  title: { color: colors.text, fontSize: 20, fontWeight: '700', marginBottom: 6 },
  body: { color: colors.mutedStrong, fontSize: 15, lineHeight: 22, marginBottom: 8 },
  demo: { color: colors.goldLight, fontSize: 13, marginBottom: 6 },
  option: {
    minHeight: 52,
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  optionText: { color: colors.text, fontSize: 16, fontWeight: '700' },
  destructive: { color: colors.danger },
  mutedText: { color: colors.mutedStrong, fontWeight: '600' },
  disabled: { opacity: 0.5 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20, marginTop: 8 },
});
