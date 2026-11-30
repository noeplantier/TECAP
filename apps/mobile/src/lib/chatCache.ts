import type { InfiniteData } from '@tanstack/react-query';
import type { ChatMessageRecord, MessageCursor, MessagesPage } from '../services/chat';

export type MessagesCache = InfiniteData<MessagesPage, MessageCursor | null>;

/** Newest first; messages that share a timestamp are ordered by id so the order is stable. */
export function compareNewestFirst(a: ChatMessageRecord, b: ChatMessageRecord): number {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id);
}

/**
 * Inserts or updates one message in the cached pages. A message already present (same id) is
 * updated in place, so a live event, a refetch and the server's reply to our own send never
 * produce a duplicate. Returns undefined when nothing is cached yet.
 */
export function mergeMessage(
  data: MessagesCache | undefined,
  message: ChatMessageRecord,
): MessagesCache | undefined {
  if (!data) return data;
  let found = false;
  const pages = data.pages.map((page) => ({
    ...page,
    messages: page.messages.map((existing) => {
      if (existing.id !== message.id) return existing;
      found = true;
      // A read receipt never goes back to "unread".
      return { ...existing, ...message, readAt: message.readAt ?? existing.readAt };
    }),
  }));
  if (found) return { ...data, pages };
  const [first, ...rest] = pages;
  if (!first) {
    return { ...data, pages: [{ messages: [message], nextCursor: null }], pageParams: [null] };
  }
  return {
    ...data,
    pages: [{ ...first, messages: [message, ...first.messages].sort(compareNewestFirst) }, ...rest],
  };
}

export function flattenMessages(
  data: Pick<MessagesCache, 'pages'> | undefined,
): ChatMessageRecord[] {
  const seen = new Set<string>();
  const result: ChatMessageRecord[] = [];
  for (const page of data?.pages ?? []) {
    for (const message of page.messages) {
      if (seen.has(message.id)) continue;
      seen.add(message.id);
      result.push(message);
    }
  }
  return result.sort(compareNewestFirst);
}

/** Marks every incoming message as read in the cache, once the server confirmed it. */
export function markIncomingRead(
  data: MessagesCache | undefined,
  userId: string,
  readAt: string,
): MessagesCache | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      messages: page.messages.map((message) =>
        message.senderId !== userId && !message.readAt ? { ...message, readAt } : message,
      ),
    })),
  };
}
