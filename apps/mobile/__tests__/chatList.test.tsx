import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ChatListScreen } from '../src/screens/ChatListScreen';
import { SessionProvider } from '../src/state/SessionProvider';
import type { ConversationSummary } from '../src/services/chat';

const mockFetchSummaries = jest.fn();

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: () => undefined,
}));
jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchConversationSummaries: (...a: unknown[]) => mockFetchSummaries(...a),
  getCurrentSession: () => Promise.resolve({ user: { id: 'me', email: 'me@example.test' } }),
  onAuthChange: () => () => undefined,
}));

const navigation = { navigate: jest.fn() };
const profile = (name: string) => ({
  id: name,
  name,
  age: 28,
  city: 'Saint-Brieuc',
  photo: '',
  gender: 'x',
  seeking: 'x',
  bio: '',
  interests: [],
  tags: [],
  distance: '',
  gallery: [],
  willMatchOnLike: false,
});
const now = Date.now();
const summary = (
  id: string,
  name: string,
  extra: Partial<ConversationSummary> = {},
): ConversationSummary => ({
  id,
  matchedAt: new Date(now - 86_400_000).toISOString(),
  profile: profile(name),
  unreadCount: 0,
  ...extra,
});

const clients: QueryClient[] = [];
function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <ChatListScreen navigation={navigation} />
      </SessionProvider>
    </QueryClientProvider>,
  );
}
beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('ChatListScreen (backend)', () => {
  it('shows the last message, who wrote it and the unread count of each conversation', async () => {
    mockFetchSummaries.mockResolvedValue([
      summary('m1', 'Léa', {
        unreadCount: 2,
        lastMessage: {
          id: 'x',
          text: 'à ce soir ?',
          createdAt: new Date(now - 60_000).toISOString(),
          senderId: 'lea',
          readAt: null,
        },
      }),
      summary('m2', 'Tom', {
        lastMessage: {
          id: 'y',
          text: 'ok pour 21h',
          createdAt: new Date(now - 3_600_000).toISOString(),
          senderId: 'me',
          readAt: null,
        },
      }),
      summary('m3', 'Ana'),
    ]);
    renderList();
    expect(await screen.findByText('Léa, 28')).toBeTruthy();
    expect(screen.getByText('à ce soir ?')).toBeTruthy();
    expect(screen.getByText('Toi : ok pour 21h')).toBeTruthy();
    // A new match with no message yet stays in Principal, so it is never hidden.
    expect(screen.getByText('Nouveau match · commence la conversation')).toBeTruthy();
    expect(screen.getByTestId('unread-m1')).toBeTruthy();
    expect(screen.queryByTestId('unread-m2')).toBeNull();
    expect(screen.getByText('3 conversations · 2 non lus')).toBeTruthy();
  });

  it('sorts the newest conversation first inside a day', async () => {
    mockFetchSummaries.mockResolvedValue([
      summary('older', 'Ancienne', {
        lastMessage: {
          id: 'a',
          text: 'a',
          createdAt: new Date(now - 7_200_000).toISOString(),
          senderId: 'x',
          readAt: null,
        },
      }),
      summary('newer', 'Récente', {
        lastMessage: {
          id: 'b',
          text: 'b',
          createdAt: new Date(now - 60_000).toISOString(),
          senderId: 'x',
          readAt: null,
        },
      }),
    ]);
    renderList();
    await screen.findByText('Récente, 28');
    const names = screen.getAllByText(/, 28$/).map((node) => node.props.children);
    expect(names.join('|')).toBe('Récente, 28|Ancienne, 28');
  });

  it('keeps old read conversations in Général and lets the person switch tabs', async () => {
    const old = new Date(now - 20 * 86_400_000).toISOString();
    mockFetchSummaries.mockResolvedValue([
      summary('recent', 'Récente', {
        lastMessage: {
          id: 'r',
          text: 'salut',
          createdAt: new Date(now - 60_000).toISOString(),
          senderId: 'x',
          readAt: null,
        },
      }),
      summary('old', 'Ancienne', {
        lastMessage: { id: 'o', text: 'vieux message', createdAt: old, senderId: 'x', readAt: old },
      }),
    ]);
    renderList();
    expect(await screen.findByText('Récente, 28')).toBeTruthy();
    expect(screen.queryByText('Ancienne, 28')).toBeNull();
    expect(screen.getByText('2 conversations')).toBeTruthy();
    fireEvent.press(screen.getByTestId('inbox-tab-general'));
    expect(screen.getByText('Ancienne, 28')).toBeTruthy();
    expect(screen.queryByText('Récente, 28')).toBeNull();
  });

  it('collapses long lists behind Voir plus / Voir moins without dropping any conversation', async () => {
    mockFetchSummaries.mockResolvedValue(
      Array.from({ length: 9 }, (_, index) =>
        summary(`c${index}`, `Contact${index}`, {
          lastMessage: {
            id: `m${index}`,
            text: `message ${index}`,
            createdAt: new Date(now - (index + 1) * 60_000).toISOString(),
            senderId: 'x',
            readAt: null,
          },
        }),
      ),
    );
    renderList();
    expect(await screen.findByText('Contact0, 28')).toBeTruthy();
    expect(screen.queryByText('Contact8, 28')).toBeNull();
    expect(screen.getByText('Voir plus (3)')).toBeTruthy();
    fireEvent.press(screen.getByTestId('inbox-toggle'));
    expect(screen.getByText('Contact8, 28')).toBeTruthy();
    expect(screen.getAllByText(/^Contact\d, 28$/)).toHaveLength(9);
    fireEvent.press(screen.getByText('Voir moins'));
    expect(screen.queryByText('Contact8, 28')).toBeNull();
  });

  it('opens a conversation with its id', async () => {
    mockFetchSummaries.mockResolvedValue([summary('m1', 'Léa')]);
    renderList();
    fireEvent.press(await screen.findByText('Léa, 28'));
    expect(navigation.navigate).toHaveBeenCalledWith('Conversation', { matchId: 'm1' });
  });

  it('shows a useful empty state', async () => {
    mockFetchSummaries.mockResolvedValue([]);
    renderList();
    expect(await screen.findByText('Pas encore de conversation')).toBeTruthy();
    fireEvent.press(screen.getByText('Découvrir des profils'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'DiscoverTab',
      params: { screen: 'DiscoverHome' },
    });
  });

  it('shows an honest error with a retry when nothing could be loaded', async () => {
    mockFetchSummaries.mockRejectedValueOnce(new TypeError('Network request failed'));
    renderList();
    expect(await screen.findByText('Conversations indisponibles')).toBeTruthy();
    expect(screen.getByText(/Connexion impossible/)).toBeTruthy();
    mockFetchSummaries.mockResolvedValue([summary('m1', 'Léa')]);
    fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByText('Léa, 28')).toBeTruthy();
  });
});
