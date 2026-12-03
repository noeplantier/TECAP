import { db, requireUserId } from './client';

export type MyPass = {
  id: string;
  state: 'generated' | 'used' | 'invalid';
  usedAt: string | null;
  eventName: string;
  venue: string;
  city: string;
  startsAt: string;
};

/** The person's own TÉCAP Night passes, with their event. Row-level security limits both reads. */
export async function fetchMyPasses(): Promise<MyPass[]> {
  const userId = await requireUserId();
  const { data: passes, error } = await db()
    .from('passes')
    .select('id, state, used_at, event_id')
    .eq('user_id', userId);
  if (error) throw error;
  if (!passes?.length) return [];
  const { data: events, error: eventsError } = await db()
    .from('events')
    .select('id, name, venue, city, starts_at')
    .in(
      'id',
      passes.map((pass) => pass.event_id),
    );
  if (eventsError) throw eventsError;
  return passes
    .flatMap((pass) => {
      const event = events?.find((item) => item.id === pass.event_id);
      // A pass whose event cannot be read is not shown as a pass for an unknown night.
      if (!event) return [];
      return [
        {
          id: pass.id,
          state: pass.state,
          usedAt: pass.used_at,
          eventName: event.name,
          venue: event.venue,
          city: event.city,
          startsAt: event.starts_at,
        },
      ];
    })
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}
