import { db } from './client';

export type ReportReason =
  | 'harassment'
  | 'fake_profile'
  | 'inappropriate_content'
  | 'spam'
  | 'underage'
  | 'safety'
  | 'other';

/** Blocks a person: hidden from discovery, matches, messages, statuses and photos, both ways. */
export async function blockProfile(targetId: string) {
  const { error } = await db().rpc('block_profile', { p_target: targetId });
  if (error) throw error;
}

export async function unblockProfile(targetId: string) {
  const { error } = await db().rpc('unblock_profile', { p_target: targetId });
  if (error) throw error;
}

/** Sends a report to moderation. Resolves with the report id only once the server stored it. */
export async function reportProfile(input: {
  targetId: string;
  reason: ReportReason;
  details?: string;
  messageId?: string;
}): Promise<string> {
  const { data, error } = await db().rpc('report_profile', {
    p_target: input.targetId,
    p_reason: input.reason,
    p_details: input.details,
    p_message_id: input.messageId,
  });
  if (error) throw error;
  if (typeof data !== 'string' || !data) throw new Error('Réponse du serveur invalide.');
  return data;
}

export type BlockedProfile = { profileId: string; firstName: string; blockedAt: string };

/** The people the person blocked (first name and date only), so a block can be undone. */
export async function fetchBlockedProfiles(): Promise<BlockedProfile[]> {
  const { data, error } = await db().rpc('get_blocked_profiles');
  if (error) throw error;
  return (
    (Array.isArray(data) ? data : []) as Array<{
      profile_id: string;
      first_name: string;
      blocked_at: string;
    }>
  ).map((row) => ({
    profileId: row.profile_id,
    firstName: row.first_name,
    blockedAt: row.blocked_at,
  }));
}
