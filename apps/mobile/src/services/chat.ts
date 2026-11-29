import type { Tables } from '@tecap/supabase-types';
import type { DemoProfile } from '../lib/demo';
import { db, requireUserId } from './client';
import { attachSignedPhotos } from './photos';
import { subscribeToTable } from './realtime';

export type MatchSummary = {
  id: string;
  profile: DemoProfile;
  lastMessage?: { text: string; createdAt: string; senderId: string };
};

export type Conversation = {
  id: string;
  profile: DemoProfile;
  messages: Array<{ id: string; text: string; createdAt: string; senderId: string }>;
};

type MatchProfileRow = {
  match_id: string;
  profile_id: string;
  first_name: string;
  age: number;
  city: string;
  bio: string;
  avatar_path: string | null;
  gender: string | null;
  seeking: string | null;
};

function matchProfileToCard(profile: MatchProfileRow): DemoProfile {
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

async function fetchOwnMatches(userId: string): Promise<Tables<'matches'>[]> {
  const { data, error } = await db()
    .from('matches')
    .select('*')
    .or(`user_a.eq.${userId},user_b.eq.${userId}`);
  if (error) throw error;
  return data ?? [];
}

export async function fetchMatches(): Promise<MatchSummary[]> {
  const userId = await requireUserId();
  const matches = await fetchOwnMatches(userId);
  if (!matches.length) return [];
  const matchIds = matches.map((match) => match.id);
  const { data: profiles, error: profileError } = await db().rpc('get_match_profiles', {
    p_match_ids: matchIds,
  });
  if (profileError) throw profileError;
  const { data: messages, error: messageError } = await db()
    .from('messages')
    .select('*')
    .in('match_id', matchIds)
    .order('created_at', { ascending: false });
  if (messageError) throw messageError;
  const profileByMatchId = new Map(
    ((profiles ?? []) as MatchProfileRow[]).map((profile) => [profile.match_id, profile]),
  );
  const lastMessageByMatch = new Map<string, Tables<'messages'>>();
  for (const message of messages ?? [])
    if (!lastMessageByMatch.has(message.match_id))
      lastMessageByMatch.set(message.match_id, message);
  const summaries = matches
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .flatMap((match) => {
      const profile = profileByMatchId.get(match.id);
      if (!profile) return [];
      const lastMessage = lastMessageByMatch.get(match.id);
      return [
        {
          id: match.id,
          profile: matchProfileToCard(profile),
          lastMessage: lastMessage
            ? {
                text: lastMessage.body,
                createdAt: lastMessage.created_at,
                senderId: lastMessage.sender_id,
              }
            : undefined,
        },
      ];
    });
  const signedProfiles = await attachSignedPhotos(summaries.map((summary) => summary.profile));
  return summaries.map((summary, index) => ({ ...summary, profile: signedProfiles[index]! }));
}

export async function fetchConversation(matchId: string): Promise<Conversation> {
  const [{ data: profiles, error: profileError }, { data: messages, error: messagesError }] =
    await Promise.all([
      db().rpc('get_match_profiles', { p_match_ids: [matchId] }),
      db()
        .from('messages')
        .select('*')
        .eq('match_id', matchId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
  if (profileError) throw profileError;
  if (messagesError) throw messagesError;
  const profile = ((profiles ?? []) as MatchProfileRow[]).find((row) => row.match_id === matchId);
  if (!profile) throw new Error('Conversation inaccessible.');
  const { error: readError } = await db().rpc('mark_conversation_read', { p_match_id: matchId });
  if (readError) throw readError;
  const [signedProfile] = await attachSignedPhotos([matchProfileToCard(profile)]);
  return {
    id: matchId,
    profile: signedProfile!,
    messages: (messages ?? [])
      .slice()
      .reverse()
      .map((message) => ({
        id: message.id,
        text: message.body,
        createdAt: message.created_at,
        senderId: message.sender_id,
      })),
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
}): Promise<{ id: string }> {
  const { data, error } = await db().rpc('send_chat_message', {
    p_match_id: input.matchId,
    p_body: input.body,
    p_client_message_id: input.clientMessageId ?? newClientMessageId(),
  });
  if (error) throw error;
  const message = data as { id?: string } | null;
  if (!message?.id) throw new Error('Réponse du serveur invalide.');
  // Best effort: the message is already stored, a missed push must not turn it into a failure.
  await db()
    .functions.invoke('send-social-push', {
      body: { type: 'message', matchId: input.matchId, messageId: message.id },
    })
    .catch(() => undefined);
  return { id: message.id };
}

export async function fetchUnreadMessageCount(): Promise<number> {
  const { data, error } = await db().rpc('get_unread_message_count');
  if (error) throw error;
  return Number(data ?? 0);
}

export function subscribeToConversation(matchId: string, onChange: () => void) {
  return subscribeToTable({
    channel: `tecap-conversation-${matchId}`,
    table: 'messages',
    filter: `match_id=eq.${matchId}`,
    onChange: () => onChange(),
  });
}

export function subscribeToMessages(channelId: string, onChange: () => void) {
  return subscribeToTable({
    channel: `tecap-messages-${channelId}`,
    table: 'messages',
    onChange: () => onChange(),
  });
}
