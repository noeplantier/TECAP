import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatClock, INTENT_LABELS, STATUS_LABELS } from '../../lib/invitations';
import type { CatchRequest } from '../../services/invitations';
import { colors, radius, spacing } from '../../theme';

/** Flips a pending invitation to "expired" at its expiry time, without waiting for a refetch. */
function useIsExpired(request: CatchRequest): boolean {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (request.status !== 'pending') return;
    const remaining = Date.parse(request.expiresAt) - Date.now();
    if (remaining <= 0) {
      setNow(Date.now());
      return;
    }
    const timer = setTimeout(() => setNow(Date.now()), Math.min(remaining + 50, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [request.expiresAt, request.status]);
  return request.status === 'pending' && Date.parse(request.expiresAt) <= now;
}

export type InvitationAnswer = {
  status: 'accepted' | 'declined' | 'alternative';
  alternativeMessage?: string;
};

/**
 * "On se capte ce soir ?" inside the conversation. The receiver can accept, decline or propose
 * something else while it is pending and not expired; the sender sees the state. Nothing here
 * promises a meeting.
 */
export function InvitationCard({
  request: rawRequest,
  userId,
  partnerName,
  onRespond,
  responding = false,
  errorMessage,
}: {
  request: CatchRequest;
  userId: string | undefined;
  partnerName: string;
  onRespond: (answer: InvitationAnswer) => void;
  responding?: boolean;
  errorMessage?: string | null;
}) {
  const expired = useIsExpired(rawRequest);
  const request: CatchRequest = expired ? { ...rawRequest, status: 'expired' } : rawRequest;
  const [proposing, setProposing] = useState(false);
  const [alternative, setAlternative] = useState('');
  const mine = request.senderId === userId;
  const canAnswer = !mine && request.status === 'pending';
  const until = formatClock(request.expiresAt);
  const headline = mine ? 'Ton invitation' : `${partnerName} te propose`;
  const detail = [INTENT_LABELS[request.intent], request.venue, request.timeOption].filter(Boolean);

  let stateText: string;
  if (request.status === 'pending')
    stateText = mine
      ? `En attente de la réponse de ${partnerName}${until ? ` · valable jusqu’à ${until}` : ''}`
      : `Valable jusqu’à ${until ?? 'ce soir'}`;
  else if (request.status === 'accepted')
    stateText = mine ? `${partnerName} a accepté` : 'Tu as accepté';
  else if (request.status === 'declined')
    stateText = mine ? `${partnerName} ne peut pas ce soir` : 'Tu as décliné';
  else if (request.status === 'alternative')
    stateText = mine
      ? `${partnerName} propose : « ${request.alternativeMessage ?? 'une autre idée'} »`
      : `Tu as proposé : « ${request.alternativeMessage ?? 'une autre idée'} »`;
  else stateText = 'Cette invitation a expiré';

  return (
    <View
      style={styles.card}
      accessible={false}
      testID={`invitation-${request.id}`}
      accessibilityLabel={`${headline}. ${detail.join(', ')}. ${STATUS_LABELS[request.status]}`}
    >
      <View style={styles.head}>
        <Text style={styles.icon}>✦</Text>
        <View style={styles.headCopy}>
          <Text style={styles.title}>On se capte ce soir ?</Text>
          <Text style={styles.sub}>{headline}</Text>
        </View>
        <Text style={[styles.chip, request.status === 'accepted' && styles.chipOk]}>
          {STATUS_LABELS[request.status]}
        </Text>
      </View>
      <Text style={styles.detail}>{detail.join(' · ')}</Text>
      {request.message ? <Text style={styles.quote}>« {request.message} »</Text> : null}
      <Text style={styles.state}>{stateText}</Text>

      {canAnswer && !proposing ? (
        <View style={styles.actions}>
          <Pressable
            disabled={responding}
            onPress={() => onRespond({ status: 'accepted' })}
            accessibilityRole='button'
            style={[styles.primary, responding && styles.disabled]}
          >
            <Text style={styles.primaryText}>Accepter</Text>
          </Pressable>
          <Pressable
            disabled={responding}
            onPress={() => onRespond({ status: 'declined' })}
            accessibilityRole='button'
            style={[styles.secondary, responding && styles.disabled]}
          >
            <Text style={styles.secondaryText}>Pas ce soir</Text>
          </Pressable>
          <Pressable
            disabled={responding}
            onPress={() => setProposing(true)}
            accessibilityRole='button'
            style={[styles.secondary, responding && styles.disabled]}
          >
            <Text style={styles.secondaryText}>Autre chose</Text>
          </Pressable>
        </View>
      ) : null}

      {canAnswer && proposing ? (
        <View style={styles.proposal}>
          <TextInput
            value={alternative}
            onChangeText={setAlternative}
            placeholder='Plutôt un café demain ?'
            placeholderTextColor={colors.muted}
            maxLength={280}
            style={styles.input}
            accessibilityLabel='Ta proposition'
          />
          <View style={styles.actions}>
            <Pressable
              disabled={responding || !alternative.trim()}
              onPress={() =>
                onRespond({ status: 'alternative', alternativeMessage: alternative.trim() })
              }
              accessibilityRole='button'
              style={[styles.primary, (responding || !alternative.trim()) && styles.disabled]}
            >
              <Text style={styles.primaryText}>Envoyer</Text>
            </Pressable>
            <Pressable
              onPress={() => setProposing(false)}
              accessibilityRole='button'
              style={styles.secondary}
            >
              <Text style={styles.secondaryText}>Annuler</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {errorMessage ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {errorMessage}
        </Text>
      ) : null}
      <Text style={styles.disclaimer}>Aucun rendez-vous n’est garanti.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: 14,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.pinkSoft,
    backgroundColor: colors.pinkWash,
    gap: 6,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { color: colors.pink, fontSize: 22 },
  headCopy: { flex: 1 },
  title: { color: colors.text, fontSize: 15, fontWeight: '900' },
  sub: { color: colors.mutedStrong, fontSize: 13, marginTop: 2 },
  chip: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
    borderWidth: 1,
    borderColor: colors.lineBright,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  chipOk: { borderColor: colors.green, color: colors.green },
  detail: { color: colors.text, fontSize: 15, fontWeight: '700' },
  quote: { color: colors.mutedStrong, fontSize: 14, fontStyle: 'italic' },
  state: { color: colors.mutedStrong, fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  primary: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.text, fontWeight: '900', fontSize: 14 },
  secondary: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.45 },
  proposal: { gap: 8, marginTop: 4 },
  input: {
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  error: { color: colors.danger, fontSize: 13 },
  disclaimer: { color: colors.muted, fontSize: 12 },
});
