import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SessionProvider, useSession } from '../src/state/SessionProvider';

let mockInitialSession: unknown = null;
let mockListener: ((session: unknown) => void) | undefined;

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  getCurrentSession: jest.fn(() => Promise.resolve(mockInitialSession)),
  onAuthChange: jest.fn((callback: (session: unknown) => void) => {
    mockListener = callback;
    return () => undefined;
  }),
}));

const clients: QueryClient[] = [];
function setup(initial: unknown) {
  mockInitialSession = initial;
  mockListener = undefined;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
  return { wrapper, client };
}
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('session provider (backend mode)', () => {
  it('starts loading, then reflects the stored session', async () => {
    const { wrapper } = setup({ user: { id: 'u1', email: 'a@b.fr' } });
    const { result } = renderHook(() => useSession(), { wrapper });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current).toMatchObject({ status: 'signedIn', userId: 'u1' }));
  });

  it('signs the UI out and wipes cached data when the session ends', async () => {
    const { wrapper, client } = setup({ user: { id: 'u1', email: 'a@b.fr' } });
    const { result } = renderHook(() => useSession(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('signedIn'));
    client.setQueryData(['backend-matches'], [{ id: 'private-match' }]);
    act(() => mockListener?.(null));
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
    expect(client.getQueryData(['backend-matches'])).toBeUndefined();
  });

  it('drops the previous account data when another account signs in', async () => {
    const { wrapper, client } = setup({ user: { id: 'u1', email: 'a@b.fr' } });
    const { result } = renderHook(() => useSession(), { wrapper });
    await waitFor(() => expect(result.current.userId).toBe('u1'));
    client.setQueryData(['backend-matches'], [{ id: 'private-match' }]);
    act(() => mockListener?.({ user: { id: 'u2', email: 'c@d.fr' } }));
    await waitFor(() => expect(result.current.userId).toBe('u2'));
    expect(client.getQueryData(['backend-matches'])).toBeUndefined();
  });

  it('reports signed out when there is no stored session', async () => {
    const { wrapper } = setup(null);
    const { result } = renderHook(() => useSession(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
  });
});
