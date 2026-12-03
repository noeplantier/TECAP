import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatClock } from '../../lib/invitations';
import type { TimelineMessage } from '../../lib/chatTimeline';
import { colors } from '../../theme';

const STATUS_TEXT = {
  sending: 'Envoi…',
  failed: 'Non envoyé',
  sent: 'Envoyé',
  read: 'Lu',
} as const;

/** One message. Own messages show their delivery state; a failed one offers retry and discard. */
export function MessageBubble({
  item,
  onRetry,
  onDiscard,
}: {
  item: TimelineMessage;
  onRetry: (clientMessageId: string) => void;
  onDiscard: (clientMessageId: string) => void;
}) {
  const time = formatClock(new Date(item.createdAt).toISOString());
  const status = item.mine && item.showStatus ? STATUS_TEXT[item.status] : null;
  return (
    <View
      style={[styles.wrap, item.mine && styles.wrapMine]}
      accessible
      accessibilityLabel={`${item.mine ? 'Toi' : 'Elle ou lui'}, ${time ?? ''}. ${item.text}${status ? `. ${status}` : ''}`}
    >
      <View
        style={[
          styles.bubble,
          item.mine && styles.bubbleMine,
          item.status === 'failed' && styles.bubbleFailed,
        ]}
      >
        <Text style={styles.text}>{item.text}</Text>
      </View>
      <Text style={[styles.meta, item.status === 'failed' && styles.metaFailed]}>
        {time}
        {status ? ` · ${status}` : ''}
      </Text>
      {item.status === 'failed' && item.clientMessageId ? (
        <View style={styles.actions}>
          <Pressable
            onPress={() => onRetry(item.clientMessageId!)}
            accessibilityRole='button'
            accessibilityLabel='Réessayer d’envoyer ce message'
            style={styles.action}
          >
            <Text style={styles.actionText}>Réessayer</Text>
          </Pressable>
          <Pressable
            onPress={() => onDiscard(item.clientMessageId!)}
            accessibilityRole='button'
            accessibilityLabel='Supprimer ce message non envoyé'
            style={styles.action}
          >
            <Text style={styles.actionTextMuted}>Supprimer</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'flex-start', marginBottom: 10, paddingHorizontal: 16 },
  wrapMine: { alignItems: 'flex-end' },
  bubble: {
    backgroundColor: colors.surfaceStrong,
    maxWidth: '80%',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 20,
    borderBottomLeftRadius: 6,
  },
  bubbleMine: {
    backgroundColor: colors.pinkAction,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 6,
  },
  bubbleFailed: { opacity: 0.7, borderWidth: 1, borderColor: colors.danger },
  text: { color: colors.text, fontSize: 16, lineHeight: 22 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 3, paddingHorizontal: 4 },
  metaFailed: { color: colors.danger },
  actions: { flexDirection: 'row', gap: 4 },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 10 },
  actionText: { color: colors.pinkLight, fontWeight: '800', fontSize: 14 },
  actionTextMuted: { color: colors.mutedStrong, fontWeight: '700', fontSize: 14 },
});
