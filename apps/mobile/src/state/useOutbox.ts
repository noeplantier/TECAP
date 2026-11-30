import { create } from 'zustand';

/**
 * Messages typed by the person that the server has not confirmed yet. Kept outside the
 * screen so leaving and re-opening a conversation does not lose a failed message.
 * - sending: request in flight
 * - failed: the request failed; nothing is lost, the person can retry or discard it
 * - sent: the server confirmed it; hidden as soon as the loaded messages contain it
 */
export type OutboxStatus = 'sending' | 'failed' | 'sent';
export type OutboxItem = {
  clientMessageId: string;
  body: string;
  createdAt: number;
  status: OutboxStatus;
};

type OutboxState = {
  byMatch: Record<string, OutboxItem[]>;
  add: (matchId: string, item: OutboxItem) => void;
  setStatus: (matchId: string, clientMessageId: string, status: OutboxStatus) => void;
  remove: (matchId: string, clientMessageId: string) => void;
  /** Drops "sent" items the server now returns. Failed or sending items are never dropped here. */
  prune: (matchId: string, serverClientIds: ReadonlySet<string>) => void;
  clear: () => void;
};

export const useOutbox = create<OutboxState>()((set) => ({
  byMatch: {},
  add: (matchId, item) =>
    set((state) => ({
      byMatch: {
        ...state.byMatch,
        [matchId]: [
          ...(state.byMatch[matchId] ?? []).filter(
            (existing) => existing.clientMessageId !== item.clientMessageId,
          ),
          item,
        ],
      },
    })),
  setStatus: (matchId, clientMessageId, status) =>
    set((state) => ({
      byMatch: {
        ...state.byMatch,
        [matchId]: (state.byMatch[matchId] ?? []).map((item) =>
          item.clientMessageId === clientMessageId ? { ...item, status } : item,
        ),
      },
    })),
  remove: (matchId, clientMessageId) =>
    set((state) => ({
      byMatch: {
        ...state.byMatch,
        [matchId]: (state.byMatch[matchId] ?? []).filter(
          (item) => item.clientMessageId !== clientMessageId,
        ),
      },
    })),
  prune: (matchId, serverClientIds) =>
    set((state) => {
      const items = state.byMatch[matchId] ?? [];
      const kept = items.filter(
        (item) => !(item.status === 'sent' && serverClientIds.has(item.clientMessageId)),
      );
      return kept.length === items.length
        ? state
        : { byMatch: { ...state.byMatch, [matchId]: kept } };
    }),
  clear: () => set({ byMatch: {} }),
}));
