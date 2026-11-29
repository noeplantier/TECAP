import { db } from './client';

type ChangeEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';

/**
 * Subscribes to Postgres changes on one table and returns a synchronous, idempotent cleanup.
 * Row-level security still applies to what Realtime delivers. Reconnection and de-duplication
 * policies are added with the chat work; callers only ever deal with `unsubscribe`.
 */
export function subscribeToTable<Row = unknown>(options: {
  channel: string;
  table: string;
  event?: ChangeEvent;
  filter?: string;
  onChange: (row: Row | undefined) => void;
}): () => void {
  const client = db();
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
      (payload) => options.onChange(payload.new as Row | undefined),
    )
    .subscribe();
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    void client.removeChannel(channel);
  };
}
