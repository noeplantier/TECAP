import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { EmptyState } from '../components/StateViews';
import { useSendCatchRequest } from '../hooks';
import { demoProfiles } from '../lib/demo';
import {
  INTENT_LABELS,
  INTENTS,
  INVITATION_VALIDITY_HOURS,
  TIME_OPTIONS,
} from '../lib/invitations';
import { isBackendEnabled } from '../lib/runtime';
import { goToMessages } from '../navigation/routes';
import { describeError, newClientMessageId, type CatchIntent } from '../services';
import { useAppStore } from '../state/useAppStore';
import { colors, radius, spacing } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type Route = {
  params?: {
    matchId?: string;
    profileId?: string;
    profileName?: string;
    profilePhoto?: string;
    venue?: string;
  };
};

/**
 * "On se capte ce soir ?" — an invitation to a person you matched with. Intent is required;
 * place, time and a word are optional. The other person stays free to accept, decline or
 * suggest something else, and nothing is ever guaranteed. The same idempotency key is reused
 * if sending is retried, so one tap never creates two invitations.
 */
export function InvitationFlowScreen({
  navigation,
  route,
}: {
  navigation: Navigation;
  route?: Route;
}) {
  const params = route?.params ?? {};
  const demoPartner = isBackendEnabled
    ? undefined
    : (demoProfiles.find((profile) => profile.id === params.profileId) ?? demoProfiles[2]);
  const matchId = params.matchId ?? (demoPartner ? `demo-request-${demoPartner.id}` : undefined);
  const partnerName = params.profileName ?? demoPartner?.name ?? 'cette personne';
  const partnerPhoto = params.profilePhoto ?? demoPartner?.photo;

  const sendCatchRequestLocal = useAppStore((state) => state.sendCatchRequest);
  const sendRemote = useSendCatchRequest(matchId);
  const requestKey = useRef(newClientMessageId());
  const [intent, setIntent] = useState<CatchIntent>('verre');
  const [timeOption, setTimeOption] = useState<string | null>(null);
  const [venue, setVenue] = useState(params.venue ?? '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const leave = () =>
    matchId ? goToMessages(navigation, 'Conversation', { matchId }) : navigation.goBack?.();

  if (isBackendEnabled && !matchId)
    return (
      <View style={styles.container}>
        <EmptyState
          icon='✦'
          title='Choisis d’abord une conversation'
          body='Une invitation s’envoie à une personne avec qui tu as matché.'
          action={{ label: 'Voir mes messages', onPress: () => goToMessages(navigation) }}
        />
      </View>
    );

  const send = async () => {
    if (sending) return;
    setSending(true);
    setError(null);
    const input = {
      intent,
      venue: venue.trim() || undefined,
      timeOption: timeOption ?? undefined,
      message: message.trim() || undefined,
    };
    try {
      if (isBackendEnabled) {
        await sendRemote.mutateAsync({
          matchId: matchId!,
          ...input,
          clientRequestId: requestKey.current,
        });
        requestKey.current = newClientMessageId();
      } else {
        sendCatchRequestLocal({
          matchId: matchId!,
          receiverProfileId: demoPartner?.id ?? params.profileId ?? 'demo',
          intent: input.intent,
          venue: input.venue,
          timeOption: input.timeOption,
          message: input.message,
        });
      }
      leave();
    } catch (failure) {
      const code = (failure as { code?: string } | null)?.code;
      setError(
        code === '23505'
          ? 'Une invitation est déjà en attente pour cette conversation. Attends sa réponse ou son expiration.'
          : `${describeError(failure).message} Ton invitation n’a pas été envoyée.`,
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps='handled'>
      <View style={styles.header}>
        <Pressable
          onPress={leave}
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.iconButton}
        >
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <BrandLogo size='small' />
        <View style={styles.iconButton} />
      </View>
      <View style={styles.partner}>
        {partnerPhoto ? (
          <Image source={{ uri: partnerPhoto }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarInitial}>{partnerName.slice(0, 1).toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.partnerCopy}>
          <Text style={styles.title}>On se capte ce soir ?</Text>
          <Text style={styles.subtitle}>Invitation pour {partnerName}</Text>
        </View>
      </View>
      {!isBackendEnabled ? (
        <Text style={styles.demo}>Mode démo : l’invitation reste sur cet appareil.</Text>
      ) : null}

      <Text style={styles.section}>Une idée de sortie</Text>
      <View style={styles.chips} accessibilityRole='radiogroup'>
        {INTENTS.map((item) => (
          <Pressable
            key={item}
            onPress={() => setIntent(item)}
            accessibilityRole='radio'
            accessibilityState={{ selected: intent === item }}
            style={[styles.chip, intent === item && styles.chipOn]}
          >
            <Text style={[styles.chipText, intent === item && styles.chipTextOn]}>
              {INTENT_LABELS[item]}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.section}>Moment (facultatif)</Text>
      <View style={styles.chips}>
        {TIME_OPTIONS.map((item) => (
          <Pressable
            key={item}
            onPress={() => setTimeOption(timeOption === item ? null : item)}
            accessibilityRole='radio'
            accessibilityState={{ selected: timeOption === item }}
            style={[styles.chip, timeOption === item && styles.chipOn]}
          >
            <Text style={[styles.chipText, timeOption === item && styles.chipTextOn]}>{item}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.section}>Lieu (facultatif)</Text>
      <TextInput
        value={venue}
        onChangeText={setVenue}
        placeholder='Un lieu, seulement si tu en as un en tête'
        placeholderTextColor={colors.muted}
        maxLength={120}
        style={styles.input}
        accessibilityLabel='Lieu facultatif'
      />

      <Text style={styles.section}>Un mot (facultatif)</Text>
      <TextInput
        value={message}
        onChangeText={setMessage}
        placeholder='Ex. On se retrouve pour un verre ?'
        placeholderTextColor={colors.muted}
        maxLength={280}
        multiline
        style={[styles.input, styles.multiline]}
        accessibilityLabel='Message facultatif'
      />

      <View style={styles.info}>
        <Text style={styles.infoText}>
          Valable {INVITATION_VALIDITY_HOURS} h. {partnerName} reste libre d’accepter, de refuser ou
          de proposer autre chose. Aucun rendez-vous n’est garanti.
        </Text>
      </View>

      {error ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {error}
        </Text>
      ) : null}

      <Pressable
        onPress={() => void send()}
        disabled={sending}
        accessibilityRole='button'
        style={[styles.send, sending && styles.disabled]}
      >
        <Text style={styles.sendText}>{sending ? 'Envoi…' : 'Envoyer l’invitation'}</Text>
      </Pressable>
      <Pressable onPress={leave} accessibilityRole='button' style={styles.later}>
        <Text style={styles.laterText}>Plus tard</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingTop: 28,
    paddingBottom: 60,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { color: colors.text, fontSize: 32 },
  partner: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  avatar: { width: 56, height: 56, borderRadius: 28, borderColor: colors.pink, borderWidth: 1 },
  avatarFallback: {
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: colors.text, fontSize: 24, fontWeight: '900' },
  partnerCopy: { flex: 1 },
  title: { color: colors.text, fontSize: 24, fontWeight: '900' },
  subtitle: { color: colors.mutedStrong, fontSize: 14, marginTop: 2 },
  demo: { color: colors.goldLight, fontSize: 13, marginTop: 10 },
  section: { color: colors.text, fontSize: 15, fontWeight: '800', marginTop: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipOn: { borderColor: colors.pink, backgroundColor: colors.pinkWash },
  chipText: { color: colors.mutedStrong, fontSize: 15 },
  chipTextOn: { color: colors.text, fontWeight: '800' },
  input: {
    minHeight: 48,
    marginTop: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  multiline: { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
  info: {
    marginTop: 18,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  infoText: { color: colors.mutedStrong, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20, marginTop: 14 },
  send: {
    minHeight: 52,
    marginTop: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: { color: colors.text, fontWeight: '900', fontSize: 16 },
  disabled: { opacity: 0.6 },
  later: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  laterText: { color: colors.mutedStrong, fontSize: 15 },
});
