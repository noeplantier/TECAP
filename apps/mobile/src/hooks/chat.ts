import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import {
  flattenMessages,
  markIncomingRead,
  mergeMessage,
  type MessagesCache,
} from '../lib/chatCache';
import { isBackendEnabled } from '../lib/runtime';
import {
  fetchMessagesPage,
  markConversationRead,
  newClientMessageId,
  sendMessage,
  subscribeToConversation,
  type ConversationSummary,
  type MessageCursor,
} from '../services';
import { useOutbox } from '../state/useOutbox';
import { queryKeys } from './queryKeys';

/** Messages of one conversation, newest first, loaded page by page (`fetchNextPage` = older). */
export function useConversationMessages(matchId: string | undefined) {
  return useInfiniteQuery({
    queryKey: queryKeys.messages(matchId),
    queryFn: ({ pageParam }) => fetchMessagesPage(matchId!, pageParam),
    initialPageParam: null as MessageCursor | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: isBackendEnabled && Boolean(matchId),
  });
}

/**
 * Optimistic sending. The message appears at once as "sending". On success it becomes "sent"
 * and the server copy replaces it; on failure it stays visible as "failed" with its text, and
 * `retry` sends it again with the SAME idempotency key, so it can never be stored twice.
 */
export function useChatSender(matchId: string | undefined) {
  const queryClient = useQueryClient();

  const attempt = useCallback(
    async (clientMessageId: string, body: string) => {
      if (!matchId) return;
      const outbox = useOutbox.getState();
      outbox.setStatus(matchId, clientMessageId, 'sending');
      try {
        const record = await sendMessage({ matchId, body, clientMessageId });
        queryClient.setQueryData<MessagesCache>(queryKeys.messages(matchId), (old) =>
          mergeMessage(old, record),
        );
        useOutbox.getState().setStatus(matchId, clientMessageId, 'sent');
        void queryClient.invalidateQueries({ queryKey: queryKeys.matches });
        void queryClient.invalidateQueries({ queryKey: queryKeys.unreadMessages });
      } catch {
        useOutbox.getState().setStatus(matchId, clientMessageId, 'failed');
      }
    },
    [matchId, queryClient],
  );

  const send = useCallback(
    (rawBody: string): string | null => {
      const body = rawBody.trim();
      if (!matchId || !body) return null;
      const clientMessageId = newClientMessageId();
      useOutbox.getState().add(matchId, {
        clientMessageId,
        body,
        createdAt: Date.now(),
        status: 'sending',
      });
      void attempt(clientMessageId, body);
      return clientMessageId;
    },
    [attempt, matchId],
  );

  const retry = useCallback(
    (clientMessageId: string) => {
      if (!matchId) return;
      const item = useOutbox
        .getState()
        .byMatch[matchId]?.find((candidate) => candidate.clientMessageId === clientMessageId);
      if (!item || item.status !== 'failed') return;
      void attempt(item.clientMessageId, item.body);
    },
    [attempt, matchId],
  );

  const discard = useCallback(
    (clientMessageId: string) => {
      if (matchId) useOutbox.getState().remove(matchId, clientMessageId);
    },
    [matchId],
  );

  return { send, retry, discard };
}

/** Tells the server the person read the conversation, and clears the unread counters. */
export function useMarkConversationRead(matchId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => markConversationRead(matchId!),
    onSuccess: () => {
      const readAt = new Date().toISOString();
      if (userId) {
        queryClient.setQueryData<MessagesCache>(queryKeys.messages(matchId), (old) =>
          markIncomingRead(old, userId, readAt),
        );
      }
      queryClient.setQueryData<ConversationSummary[]>(queryKeys.matches, (old) =>
        old?.map((summary) => (summary.id === matchId ? { ...summary, unreadCount: 0 } : summary)),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.unreadMessages });
    },
  });
}

/**
 * Live updates of one conversation: new messages and read receipts are merged by id (no
 * duplicates), and after a reconnection the first page is fetched again to recover whatever
 * arrived while the connection was down. The channel is removed on unmount.
 */
export function useConversationRealtime(matchId: string | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!isBackendEnabled || !matchId) return;
    const key = queryKeys.messages(matchId);
    const refreshSideData = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.matches });
      void queryClient.invalidateQueries({ queryKey: queryKeys.unreadMessages });
    };
    return subscribeToConversation(matchId, {
      onMessage: (message) => {
        if (message.matchId !== matchId) return;
        if (!queryClient.getQueryData(key)) {
          void queryClient.invalidateQueries({ queryKey: key });
        } else {
          queryClient.setQueryData<MessagesCache>(key, (old) => mergeMessage(old, message));
        }
        refreshSideData();
      },
      onReconnect: () => {
        void fetchMessagesPage(matchId)
          .then((page) => {
            for (const message of [...page.messages].reverse()) {
              queryClient.setQueryData<MessagesCache>(key, (old) => mergeMessage(old, message));
            }
          })
          .catch(() => void queryClient.invalidateQueries({ queryKey: key }))
          .finally(refreshSideData);
      },
    });
  }, [matchId, queryClient]);
}

/** Server messages of the loaded pages, newest first, without duplicates. */
export function selectServerMessages(data: MessagesCache | undefined) {
  return flattenMessages(data);
}
