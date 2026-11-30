import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { DemoProfile } from '../src/lib/demo';
import { queryKeys } from '../src/hooks/queryKeys';
import { useSwipe } from '../src/hooks/swipe';

const mockRecordSwipe = jest.fn();
jest.mock('../src/services', () => ({
  recordSwipe: (...args: unknown[]) => mockRecordSwipe(...args),
}));

const card = (id: string): DemoProfile =>
  ({
    id,
    name: id,
    age: 30,
    city: 'Saint-Brieuc',
    gender: 'x',
    seeking: 'x',
    bio: '',
    interests: [],
    tags: [],
    distance: '',
    photo: '',
    gallery: [],
    willMatchOnLike: false,
  }) as DemoProfile;

const clients: QueryClient[] = [];
function setup(deck = [card('a'), card('b'), card('c')]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  client.setQueryData(queryKeys.discoverList({}), deck);
  client.setQueryData(queryKeys.discoverList({ minAge: 25 }), deck);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useSwipe(), { wrapper });
  const ids = (filters: object = {}) =>
    (client.getQueryData<DemoProfile[]>(queryKeys.discoverList(filters)) ?? []).map((p) => p.id);
  return { client, result, ids };
}
beforeEach(() => mockRecordSwipe.mockReset());
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('useSwipe', () => {
  it('removes the card at once, in every filtered deck, and keeps it removed once recorded', async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockRecordSwipe.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { result, ids } = setup();
    let outcome: Promise<unknown> = Promise.resolve();
    act(() => {
      outcome = result.current.swipe(card('a'), 'like');
    });
    expect(ids()).toEqual(['b', 'c']);
    expect(ids({ minAge: 25 })).toEqual(['b', 'c']);
    expect(result.current.pendingIds).toEqual(['a']);
    await act(async () => {
      finish({ allowed: true, matched: false, reason: 'recorded' });
      await outcome;
    });
    expect(ids()).toEqual(['b', 'c']);
    expect(result.current.pendingIds).toEqual([]);
  });

  it('puts the card back and throws when the network fails, never reporting success', async () => {
    mockRecordSwipe.mockRejectedValue(new TypeError('Network request failed'));
    const { result, ids } = setup();
    await act(async () => {
      await expect(result.current.swipe(card('a'), 'like')).rejects.toBeInstanceOf(TypeError);
    });
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(result.current.pendingIds).toEqual([]);
  });

  it('puts the card back and reports quota_reached when the free likes are used', async () => {
    mockRecordSwipe.mockResolvedValue({ allowed: false, matched: false, reason: 'daily_limit' });
    const { result, ids } = setup();
    await act(async () => {
      await expect(result.current.swipe(card('a'), 'like')).resolves.toEqual({
        status: 'quota_reached',
      });
    });
    expect(ids()).toEqual(['a', 'b', 'c']);
  });

  it('keeps a profile removed when the server says it is no longer available', async () => {
    mockRecordSwipe.mockResolvedValue({ allowed: false, matched: false, reason: 'blocked' });
    const { result, ids } = setup();
    await act(async () => {
      await expect(result.current.swipe(card('a'), 'like')).resolves.toEqual({
        status: 'unavailable',
        reason: 'blocked',
      });
    });
    expect(ids()).toEqual(['b', 'c']);
  });

  it('sends a double gesture on the same profile once and returns the same outcome', async () => {
    mockRecordSwipe.mockResolvedValue({ allowed: true, matched: false, reason: 'recorded' });
    const { result } = setup();
    let first: Promise<unknown> = Promise.resolve();
    let second: Promise<unknown> = Promise.resolve();
    await act(async () => {
      first = result.current.swipe(card('a'), 'like');
      second = result.current.swipe(card('a'), 'like');
      await Promise.all([first, second]);
    });
    expect(first).toBe(second);
    expect(mockRecordSwipe).toHaveBeenCalledTimes(1);
  });

  it('celebrates a match only the first time it is recorded', async () => {
    mockRecordSwipe
      .mockResolvedValueOnce({ allowed: true, matched: true, reason: 'recorded', matchId: 'm1' })
      .mockResolvedValueOnce({
        allowed: true,
        matched: true,
        reason: 'already_recorded',
        matchId: 'm1',
      });
    const { result } = setup();
    await act(async () => {
      await expect(result.current.swipe(card('a'), 'like')).resolves.toMatchObject({
        status: 'recorded',
        matched: true,
        newMatch: true,
        matchId: 'm1',
      });
      await expect(result.current.swipe(card('b'), 'like')).resolves.toMatchObject({
        matched: true,
        newMatch: false,
      });
    });
  });

  it('lets a dislike through without touching the like quota rules', async () => {
    mockRecordSwipe.mockResolvedValue({ allowed: true, matched: false, reason: 'recorded' });
    const { result, client } = setup();
    const spy = jest.spyOn(client, 'invalidateQueries');
    await act(async () => {
      await result.current.swipe(card('a'), 'pass');
    });
    expect(mockRecordSwipe).toHaveBeenCalledWith('a', 'pass');
    expect(spy).not.toHaveBeenCalledWith({ queryKey: queryKeys.likeQuota });
  });
});
