import type { ChatMessageRecord } from '../services/chat';
import type { CatchRequest } from '../services/invitations';
import type { OutboxItem } from '../state/useOutbox';

export type MessageStatus = 'sending' | 'failed' | 'sent' | 'read';

export type TimelineMessage = {
  kind: 'message';
  key: string;
  createdAt: number;
  text: string;
  mine: boolean;
  /** Only meaningful for the person's own messages. */
  status: MessageStatus;
  /** True for the last own message (shows "Envoyé" / "Lu") and for any unsent message. */
  showStatus: boolean;
  clientMessageId?: string;
};
export type TimelineInvitation = {
  kind: 'invitation';
  key: string;
  createdAt: number;
  request: CatchRequest;
};
export type TimelineItem = TimelineMessage | TimelineInvitation;

/**
 * Newest first, ready for an inverted list. Merges what the server returned, what the person
 * sent and is not confirmed yet, and the invitations of the conversation.
 *
 * - A pending copy is hidden as soon as the server returned a message with the same client id,
 *   so a message is never shown twice.
 * - Only the last own message shows its "Envoyé" / "Lu" state, to keep the thread calm; an
 *   unsent or failed message always shows its state.
 */
export function buildTimeline(input: {
  serverMessages: ChatMessageRecord[];
  outbox: OutboxItem[];
  requests: CatchRequest[];
  userId: string | undefined;
}): TimelineItem[] {
  const serverClientIds = new Set(
    input.serverMessages.flatMap((m) => (m.clientMessageId ? [m.clientMessageId] : [])),
  );
  const messages: TimelineMessage[] = [
    ...input.serverMessages.map<TimelineMessage>((m) => {
      const mine = m.senderId === input.userId;
      return {
        kind: 'message',
        key: m.id,
        createdAt: Date.parse(m.createdAt),
        text: m.body,
        mine,
        status: mine ? (m.readAt ? 'read' : 'sent') : 'sent',
        showStatus: false,
        clientMessageId: m.clientMessageId ?? undefined,
      };
    }),
    ...input.outbox
      .filter((item) => !serverClientIds.has(item.clientMessageId))
      .map<TimelineMessage>((item) => ({
        kind: 'message',
        key: `outbox-${item.clientMessageId}`,
        createdAt: item.createdAt,
        text: item.body,
        mine: true,
        status: item.status === 'sent' ? 'sent' : item.status,
        showStatus: item.status !== 'sent',
        clientMessageId: item.clientMessageId,
      })),
  ];
  const invitations = input.requests.map<TimelineInvitation>((request) => ({
    kind: 'invitation',
    key: `invitation-${request.id}`,
    createdAt: Date.parse(request.createdAt),
    request,
  }));
  const all = [...messages, ...invitations].sort(
    (a, b) => b.createdAt - a.createdAt || b.key.localeCompare(a.key),
  );
  const lastMine = all.find(
    (item): item is TimelineMessage =>
      item.kind === 'message' && item.mine && (item.status === 'sent' || item.status === 'read'),
  );
  if (lastMine) lastMine.showStatus = true;
  return all;
}
