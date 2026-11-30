import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { MessagesCache } from '../src/lib/chatCache';
import { queryKeys } from '../src/hooks/queryKeys';
import { useChatSender, useConversationRealtime } from '../src/hooks/chat';
import type { ChatMessageRecord } from '../src/services/chat';
import { useOutbox } from '../src/state/useOutbox';

const mockSendMessage = jest.fn();
const mockFetchPage = jest.fn();
const mockSubscribe = jest.fn();

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services/chat'),
  sendMessage: (...args: unknown[]) => mockSendMessage(...args),
  fetchMessagesPage: (...args: unknown[]) => mockFetchPage(...args),
  subscribeToConversation: (...args: unknown[]) => mockSubscribe(...args),
  markConversationRead: jest.fn(),
}));

const record = (
  id: string,
  at: string,
  extra: Partial<ChatMessageRecord> = {},
): ChatMessageRecord => ({
  id,
  matchId: 'm1',
  senderId: 'me',
  body: id,
  createdAt: at,
  readAt: null,
  clientMessageId: null,
  ...extra,
});

const clients: QueryClient[] = [];
function setup(initial: ChatMessageRecord[] = []) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  const cache: MessagesCache = {
    pages: [{ messages: initial, nextCursor: null }],
    pageParams: [null],
  };
  client.setQueryData(queryKeys.messages('m1'), cache);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}
const messagesIn = (client: QueryClient) =>
  (client.getQueryData<MessagesCache>(queryKeys.messages('m1'))?.pages[0]?.messages ?? []).map(
    (m) => m.id,
  );

beforeEach(() => {
  mockSendMessage.mockReset();
  mockFetchPage.mockReset();
  mockSubscribe.mockReset();
  useOutbox.getState().clear();
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('useChatSender', () => {
  it('shows the message as sending at once, then as sent with the server copy', async () => {
    let resolve: (value: ChatMessageRecord) => void = () => undefined;
    mockSendMessage.mockReturnValue(new Promise((r) => (resolve = r)));
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useChatSender('m1'), { wrapper });
    let key: string | null = null;
    act(() => {
      key = result.current.send('  coucou  ');
    });
    expect(useOutbox.getState().byMatch.m1).toEqual([
      expect.objectContaining({ clientMessageId: key, body: 'coucou', status: 'sending' }),
    ]);
    await act(async () => {
      resolve(record('srv-1', '2026-11-29T10:00:00Z', { body: 'coucou', clientMessageId: key }));
    });
    expect(useOutbox.getState().byMatch.m1![0]!.status).toBe('sent');
    expect(messagesIn(client)).toEqual(['srv-1']);
  });

  it('keeps a failed message with its text and retries it with the same key, storing it once', async () => {
    mockSendMessage
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockImplementationOnce(async (input: { clientMessageId: string; body: string }) =>
        record('srv-1', '2026-11-29T10:00:00Z', {
          body: input.body,
          clientMessageId: input.clientMessageId,
        }),
      );
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useChatSender('m1'), { wrapper });
    let key = '';
    await act(async () => {
      key = result.current.send('salut')!;
    });
    await waitFor(() => expect(useOutbox.getState().byMatch.m1![0]!.status).toBe('failed'));
    expect(useOutbox.getState().byMatch.m1![0]!.body).toBe('salut');
    expect(messagesIn(client)).toEqual([]);

    await act(async () => {
      result.current.retry(key);
    });
    await waitFor(() => expect(useOutbox.getState().byMatch.m1![0]!.status).toBe('sent'));
    const keys = mockSendMessage.mock.calls.map(([input]) => input.clientMessageId);
    expect(keys).toEqual([key, key]);
    expect(messagesIn(client)).toEqual(['srv-1']);
  });

  it('ignores a retry while the message is still being sent (no double send)', async () => {
    mockSendMessage.mockReturnValue(new Promise(() => undefined));
    const { wrapper } = setup();
    const { result } = renderHook(() => useChatSender('m1'), { wrapper });
    let key = '';
    act(() => {
      key = result.current.send('salut')!;
    });
    act(() => result.current.retry(key));
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });

  it('gives each message its own key, ignores empty text, and lets a failed one be discarded', async () => {
    mockSendMessage.mockRejectedValue(new TypeError('Network request failed'));
    const { wrapper } = setup();
    const { result } = renderHook(() => useChatSender('m1'), { wrapper });
    let a: string | null = null;
    let b: string | null = null;
    let empty: string | null = 'x';
    await act(async () => {
      a = result.current.send('un');
      b = result.current.send('deux');
      empty = result.current.send('   ');
    });
    expect(a).not.toBe(b);
    expect(empty).toBeNull();
    await waitFor(() =>
      expect(useOutbox.getState().byMatch.m1!.every((item) => item.status === 'failed')).toBe(true),
    );
    act(() => result.current.discard(a!));
    expect(useOutbox.getState().byMatch.m1!.map((item) => item.body)).toEqual(['deux']);
  });
});

describe('useConversationRealtime', () => {
  type Handlers = {
    onMessage: (message: ChatMessageRecord) => void;
    onReconnect: () => void;
  };
  function captureSubscription() {
    const unsubscribe = jest.fn();
    let handlers!: Handlers;
    mockSubscribe.mockImplementation((_matchId: string, h: Handlers) => {
      handlers = h;
      return unsubscribe;
    });
    return { unsubscribe, handlers: () => handlers };
  }

  it('merges live messages without duplicates, and ignores other conversations', () => {
    const sub = captureSubscription();
    const { client, wrapper } = setup([record('a', '2026-11-29T09:00:00Z')]);
    renderHook(() => useConversationRealtime('m1'), { wrapper });
    act(() => {
      sub.handlers().onMessage(record('b', '2026-11-29T10:00:00Z', { senderId: 'them' }));
      sub.handlers().onMessage(record('b', '2026-11-29T10:00:00Z', { senderId: 'them' }));
      sub.handlers().onMessage(record('x', '2026-11-29T11:00:00Z', { matchId: 'other' }));
    });
    expect(messagesIn(client)).toEqual(['b', 'a']);
  });

  it('updates the read receipt of a message already shown', () => {
    const sub = captureSubscription();
    const { client, wrapper } = setup([record('a', '2026-11-29T09:00:00Z')]);
    renderHook(() => useConversationRealtime('m1'), { wrapper });
    act(() =>
      sub
        .handlers()
        .onMessage(record('a', '2026-11-29T09:00:00Z', { readAt: '2026-11-29T09:01:00Z' })),
    );
    const cached = client.getQueryData<MessagesCache>(queryKeys.messages('m1'))!;
    expect(cached.pages[0]!.messages[0]!.readAt).toBe('2026-11-29T09:01:00Z');
  });

  it('recovers messages missed during a disconnection when the channel is joined again', async () => {
    const sub = captureSubscription();
    mockFetchPage.mockResolvedValue({
      messages: [
        record('c', '2026-11-29T10:05:00Z', { senderId: 'them' }),
        record('b', '2026-11-29T10:00:00Z', { senderId: 'them' }),
        record('a', '2026-11-29T09:00:00Z'),
      ],
      nextCursor: null,
    });
    const { client, wrapper } = setup([record('a', '2026-11-29T09:00:00Z')]);
    renderHook(() => useConversationRealtime('m1'), { wrapper });
    await act(async () => {
      sub.handlers().onReconnect();
    });
    await waitFor(() => expect(messagesIn(client)).toEqual(['c', 'b', 'a']));
    expect(mockFetchPage).toHaveBeenCalledWith('m1');
  });

  it('removes the channel when the screen unmounts', () => {
    const sub = captureSubscription();
    const { wrapper } = setup();
    const { unmount } = renderHook(() => useConversationRealtime('m1'), { wrapper });
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
    unmount();
    expect(sub.unsubscribe).toHaveBeenCalledTimes(1);
  });
});
