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

export const NOTIFICATIONS_PAGE_SIZE = 30;

export type NotificationsPage = { items: AppNotification[]; nextCursor: string | null };

/** One page of the person's notifications, newest first. `before` is the cursor of the last page. */
export async function fetchNotificationsPage(before?: string | null): Promise<NotificationsPage> {
  let query = db()
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(NOTIFICATIONS_PAGE_SIZE + 1);
  if (before) query = query.lt('created_at', before);
  const { data, error } = await query;
  if (error) throw error;
  const rows = data ?? [];
  const items = rows.slice(0, NOTIFICATIONS_PAGE_SIZE);
  const hasMore = rows.length > NOTIFICATIONS_PAGE_SIZE;
  return { items, nextCursor: hasMore ? (items[items.length - 1]?.created_at ?? null) : null };
}

/** Deletes one of the person's own notifications (the database refuses anyone else's). */
export async function deleteNotification(id: string) {
  const userId = await requireUserId();
  const { error } = await db().from('notifications').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

/** Deletes every notification of the person. */
export async function deleteAllNotifications() {
  const userId = await requireUserId();
  const { error } = await db().from('notifications').delete().eq('user_id', userId);
  if (error) throw error;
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
