import type { Tables } from '@tecap/supabase-types';
import { db, requireUserId } from './client';
import { subscribeToTable } from './realtime';

export type AppNotification = Tables<'notifications'>;

export async function fetchNotifications(): Promise<AppNotification[]> {
  const { data, error } = await db()
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function markNotificationsRead() {
  const userId = await requireUserId();
  const { error } = await db()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
}

export async function registerPushToken(input: {
  provider: 'expo' | 'apns' | 'fcm';
  token: string;
  platform: 'ios' | 'android' | 'web';
  deviceId?: string | null;
}) {
  const userId = await requireUserId();
  const now = new Date().toISOString();
  const { error } = await db()
    .from('device_push_tokens')
    .upsert(
      {
        user_id: userId,
        provider: input.provider,
        token: input.token,
        platform: input.platform,
        device_id: input.deviceId ?? null,
        last_seen_at: now,
        disabled_at: null,
        updated_at: now,
      },
      { onConflict: 'provider,token' },
    );
  if (error) throw error;
}

/** Resolves the user id first, so the returned cleanup is always synchronous and safe to call. */
export async function subscribeToNotifications(
  onInsert: (notification?: AppNotification) => void,
): Promise<() => void> {
  const userId = await requireUserId();
  return subscribeToTable<AppNotification>({
    channel: `tecap-notifications-${userId}`,
    table: 'notifications',
    event: 'INSERT',
    filter: `user_id=eq.${userId}`,
    onChange: onInsert,
  });
}
