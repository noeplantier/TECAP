import { db } from './client';

export type CatchIntent = 'verre' | 'manger' | 'concert' | 'club' | 'improviser';
export type CatchStatus = 'pending' | 'accepted' | 'declined' | 'alternative' | 'expired';

export type CatchRequest = {
  id: string;
  matchId: string;
  senderId: string;
  receiverId: string;
  intent: CatchIntent;
  venue?: string;
  timeOption?: string;
  message?: string;
  alternativeMessage?: string;
  /** Effective status: a pending invitation past its expiry is already "expired". */
  status: CatchStatus;
  expiresAt: string;
  createdAt: string;
  respondedAt?: string;
};

type CatchRow = {
  id: string;
  match_id: string;
  sender_id: string;
  receiver_id: string;
  intent: CatchIntent;
  venue_optional: string | null;
  time_option: string | null;
  message_optional: string | null;
  alternative_message_optional: string | null;
  status: CatchStatus;
  expires_at: string;
  created_at: string;
  responded_at: string | null;
};

export function toCatchRequest(row: CatchRow): CatchRequest {
  const expired = row.status === 'pending' && Date.parse(row.expires_at) <= Date.now();
  return {
    id: row.id,
    matchId: row.match_id,
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    intent: row.intent,
    venue: row.venue_optional ?? undefined,
    timeOption: row.time_option ?? undefined,
    message: row.message_optional ?? undefined,
    alternativeMessage: row.alternative_message_optional ?? undefined,
    status: expired ? 'expired' : row.status,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    respondedAt: row.responded_at ?? undefined,
  };
}

function parseOne(data: unknown): CatchRequest {
  const row = data as Partial<CatchRow> | null;
  if (!row?.id) throw new Error('Réponse du serveur invalide.');
  return toCatchRequest(row as CatchRow);
}

/** Invitations of one conversation, newest first. No invitation is ever guaranteed to happen. */
export async function listCatchRequests(matchId: string): Promise<CatchRequest[]> {
  const { data, error } = await db().rpc('list_catch_requests', { p_match_id: matchId });
  if (error) throw error;
  return ((Array.isArray(data) ? data : []) as CatchRow[]).map(toCatchRequest);
}

/** Pass the same `clientRequestId` on a retry: the server keeps a single invitation. */
export async function sendCatchRequest(input: {
  matchId: string;
  intent: CatchIntent;
  venue?: string;
  timeOption?: string;
  message?: string;
  clientRequestId: string;
}): Promise<CatchRequest> {
  const { data, error } = await db().rpc('send_catch_request', {
    p_match_id: input.matchId,
    p_intent: input.intent,
    p_venue: input.venue,
    p_time_option: input.timeOption,
    p_message: input.message,
    p_client_request_id: input.clientRequestId,
  });
  if (error) throw error;
  return parseOne(data);
}

export async function respondToCatchRequest(input: {
  requestId: string;
  status: 'accepted' | 'declined' | 'alternative';
  alternativeMessage?: string;
}): Promise<CatchRequest> {
  const { data, error } = await db().rpc('respond_to_catch_request', {
    p_request_id: input.requestId,
    p_status: input.status,
    p_alternative_message: input.alternativeMessage,
  });
  if (error) throw error;
  return parseOne(data);
}
