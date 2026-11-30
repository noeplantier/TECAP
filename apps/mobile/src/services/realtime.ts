import { db } from './client';

type ChangeEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';
export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting' | 'down';

/**
 * Subscribes to Postgres changes on one table and returns a synchronous, idempotent cleanup.
 * Row-level security still applies to what Realtime delivers.
 *
 * - `onChange` receives the new row (undefined for deletes) and the event type.
 * - `onReconnect` fires when the channel is joined again after a drop, so callers can fetch
 *   what they missed while disconnected. Callers must also de-duplicate by row id: an event
 *   and a refetch can describe the same row.
 * - `onStatus` reports connection state for optional UI.
 */
export function subscribeToTable<Row = unknown>(options: {
  channel: string;
  table: string;
  event?: ChangeEvent;
  filter?: string;
  onChange: (row: Row | undefined, event: 'INSERT' | 'UPDATE' | 'DELETE') => void;
  onReconnect?: () => void;
  onStatus?: (status: RealtimeStatus) => void;
}): () => void {
  const client = db();
  let active = true;
  let joinedBefore = false;
  const channel = client
    .channel(options.channel)
    .on(
      'postgres_changes',
      {
        event: options.event ?? '*',
        schema: 'public',
        table: options.table,
        ...(options.filter ? { filter: options.filter } : {}),
      },
      (payload) =>
        options.onChange(
          payload.new as Row | undefined,
          payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE',
        ),
    )
    .subscribe((status) => {
      if (!active) return;
      if (status === 'SUBSCRIBED') {
        options.onStatus?.('live');
        if (joinedBefore) options.onReconnect?.();
        joinedBefore = true;
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        options.onStatus?.('reconnecting');
      } else if (status === 'CLOSED') {
        options.onStatus?.('down');
      }
    });
  options.onStatus?.('connecting');
  return () => {
    if (!active) return;
    active = false;
    void client.removeChannel(channel);
  };
}
