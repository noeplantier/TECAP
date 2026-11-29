import type { DemoProfile } from '../lib/demo';
import { db, requireUserId } from './client';
import { attachSignedPhotos } from './photos';
import { subscribeToTable, type RealtimeStatus } from './realtime';

export const MESSAGE_PAGE_SIZE = 30;
export const MAX_MESSAGE_LENGTH = 2000;

export type ChatMessageRecord = {
  id: string;
  matchId: string;
  senderId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  /** Idempotency key chosen by the sender; lets a sent message match its optimistic copy. */
  clientMessageId: string | null;
};

export type ConversationSummary = {
  id: string;
  matchedAt: string;
  profile: DemoProfile;
  lastMessage?: {
    id: string;
    text: string;
    createdAt: string;
    senderId: string;
    readAt: string | null;
  };
  unreadCount: number;
};

/** Raised when a conversation is hidden, blocked or does not belong to the person. */
export class ConversationUnavailableError extends Error {
  constructor() {
    super('Conversation inaccessible.');
    this.name = 'ConversationUnavailableError';
  }
}

type MessageRow = {
  id: string;
  match_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
  client_message_id?: string | null;
};

export function toMessageRecord(row: MessageRow): ChatMessageRecord {
  return {
    id: row.id,
    matchId: row.match_id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: row.created_at,
    readAt: row.read_at ?? null,
    clientMessageId: row.client_message_id ?? null,
  };
}

type PartnerRow = {
  profile_id: string;
  first_name: string;
  age: number;
  city: string;
  bio: string;
  avatar_path: string | null;
  gender: string | null;
  seeking: string | null;
};

function partnerToCard(profile: PartnerRow): DemoProfile {
  const photo = profile.avatar_path ?? '';
  const interests = profile.bio
    .split(/[,.]/)
    .map((value) => value.trim())
    .filter((value) => value.length > 2)
    .slice(0, 4);
  return {
    id: profile.profile_id,
    name: profile.first_name,
    age: profile.age,
    city: profile.city,
    gender: profile.gender ?? 'non renseigné',
    seeking: profile.seeking ?? 'rencontres respectueuses',
    bio: profile.bio,
    interests,
    tags: interests.slice(0, 2),
    distance: 'Match TÉCAP',
    photo,
    gallery: photo ? [photo] : [],
    willMatchOnLike: false,
  };
}

/** UUID v4 used as the idempotency key of one message. Generate once per message, reuse on retry. */
export function newClientMessageId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16);
    return (char === 'x' ? value : (value & 0x3) | 0x8).toString(16);
  });
}

type SummaryRow = PartnerRow & {
  match_id: string;
  matched_at: string;
  last_message_id: string | null;
  last_message_body: string | null;
  last_message_at: string | null;
  last_message_sender_id: string | null;
  last_message_read_at: string | null;
  unread_count: number;
};

/** The conversation list, newest activity first, in one request. */
export async function fetchConversationSummaries(): Promise<ConversationSummary[]> {
  const { data, error } = await db().rpc('get_conversation_summaries');
  if (error) throw error;
  const rows = (Array.isArray(data) ? data : []) as SummaryRow[];
  const cards = await attachSignedPhotos(rows.map(partnerToCard));
  return rows.map((row, index) => ({
    id: row.match_id,
    matchedAt: row.matched_at,
    profile: cards[index]!,
    lastMessage:
      row.last_message_id && row.last_message_body !== null && row.last_message_at
        ? {
            id: row.last_message_id,
            text: row.last_message_body,
            createdAt: row.last_message_at,
            senderId: row.last_message_sender_id ?? '',
            readAt: row.last_message_read_at,
          }
        : undefined,
    unreadCount: Number(row.unread_count ?? 0),
  }));
}

/** The other person of a conversation. Throws ConversationUnavailableError if it is hidden. */
export async function fetchMatchProfile(matchId: string): Promise<DemoProfile> {
  const { data, error } = await db().rpc('get_match_profiles', { p_match_ids: [matchId] });
  if (error) throw error;
  const row = ((data ?? []) as Array<PartnerRow & { match_id: string }>).find(
    (item) => item.match_id === matchId,
  );
  if (!row) throw new ConversationUnavailableError();
  const [card] = await attachSignedPhotos([partnerToCard(row)]);
  return card!;
}

export type MessageCursor = { at: string; id: string };
export type MessagesPage = {
  messages: ChatMessageRecord[];
  /** Cursor of the oldest message of this page, or null when there is nothing older. */
  nextCursor: MessageCursor | null;
};

/** One page of messages, newest first. Pass the previous page's `nextCursor` for older ones. */
export async function fetchMessagesPage(
  matchId: string,
  cursor?: MessageCursor | null,
): Promise<MessagesPage> {
  const { data, error } = await db().rpc('get_conversation_messages', {
    p_match_id: matchId,
    p_before_at: cursor?.at,
    p_before_id: cursor?.id,
    p_limit: MESSAGE_PAGE_SIZE,
  });
  if (error) throw error;
  const messages = ((Array.isArray(data) ? data : []) as MessageRow[]).map(toMessageRecord);
  const oldest = messages[messages.length - 1];
  return {
    messages,
    nextCursor:
      messages.length >= MESSAGE_PAGE_SIZE && oldest
        ? { at: oldest.createdAt, id: oldest.id }
        : null,
  };
}

/**
 * Sends one message. Pass the same `clientMessageId` when retrying the same message: the
 * server stores it once. Resolves only after the server confirmed the message.
 */
export async function sendMessage(input: {
  matchId: string;
  body: string;
  clientMessageId?: string;
}): Promise<ChatMessageRecord> {
  const clientMessageId = input.clientMessageId ?? newClientMessageId();
  const { data, error } = await db().rpc('send_chat_message', {
    p_match_id: input.matchId,
    p_body: input.body,
    p_client_message_id: clientMessageId,
  });
  if (error) throw error;
  const row = data as Partial<MessageRow> | null;
  if (!row?.id) throw new Error('Réponse du serveur invalide.');
  // Best effort: the message is already stored, a missed push must not turn it into a failure.
  await db()
    .functions.invoke('send-social-push', {
      body: { type: 'message', matchId: input.matchId, messageId: row.id },
    })
    .catch(() => undefined);
  return {
    id: row.id,
    matchId: row.match_id ?? input.matchId,
    senderId: row.sender_id ?? (await requireUserId()),
    body: row.body ?? input.body,
    createdAt: row.created_at ?? new Date().toISOString(),
    readAt: row.read_at ?? null,
    clientMessageId: row.client_message_id ?? clientMessageId,
  };
}

/** Marks the other person's messages as read; they see "Lu". Returns how many were updated. */
export async function markConversationRead(matchId: string): Promise<number> {
  const { data, error } = await db().rpc('mark_conversation_read', { p_match_id: matchId });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function fetchUnreadMessageCount(): Promise<number> {
  const { data, error } = await db().rpc('get_unread_message_count');
  if (error) throw error;
  return Number(data ?? 0);
}

/**
 * Live changes of one conversation (new messages and read receipts). `onReconnect` means events
 * may have been missed: refetch the first page.
 */
export function subscribeToConversation(
  matchId: string,
  handlers: {
    onMessage: (message: ChatMessageRecord) => void;
    onReconnect: () => void;
    onStatus?: (status: RealtimeStatus) => void;
  },
) {
  return subscribeToTable<MessageRow>({
    channel: `tecap-conversation-${matchId}`,
    table: 'messages',
    filter: `match_id=eq.${matchId}`,
    onChange: (row) => {
      if (row?.id && row.body !== undefined) handlers.onMessage(toMessageRecord(row));
      else handlers.onReconnect();
    },
    onReconnect: handlers.onReconnect,
    onStatus: handlers.onStatus,
  });
}

/** Any change to the person's messages, to keep the unread badge and list fresh. */
export function subscribeToMessages(
  channelId: string,
  onChange: () => void,
  onReconnect = onChange,
) {
  return subscribeToTable({
    channel: `tecap-messages-${channelId}`,
    table: 'messages',
    onChange: () => onChange(),
    onReconnect,
  });
}
