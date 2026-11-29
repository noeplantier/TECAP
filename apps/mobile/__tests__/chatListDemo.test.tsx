import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import { demoProfiles } from '../src/lib/demo';
import { ChatListScreen } from '../src/screens/ChatListScreen';
import { useAppStore } from '../src/state/useAppStore';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: () => undefined,
}));

describe('ChatListScreen (demo)', () => {
  beforeEach(() => useAppStore.getState().resetDemo());

  it('counts unread demo messages per conversation', () => {
    const profile = demoProfiles[0]!;
    useAppStore.setState({
      matches: [
        { id: 'match-1', profileId: profile.id, createdAt: Date.now(), lastActivityAt: Date.now() },
      ],
      messages: [
        {
          id: '1',
          matchId: 'match-1',
          sender: 'them',
          text: 'salut',
          createdAt: Date.now() - 2000,
          read: false,
        },
        {
          id: '2',
          matchId: 'match-1',
          sender: 'them',
          text: 'ça va ?',
          createdAt: Date.now() - 1000,
          read: false,
        },
        {
          id: '3',
          matchId: 'match-1',
          sender: 'me',
          text: 'oui',
          createdAt: Date.now(),
          read: true,
        },
      ],
    });
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
    render(
      <QueryClientProvider client={client}>
        <ChatListScreen navigation={{ navigate: jest.fn() }} />
      </QueryClientProvider>,
    );
    client.clear();
    expect(screen.getByTestId('unread-match-1')).toBeTruthy();
    expect(screen.getByText('1 conversation · 2 non lus')).toBeTruthy();
  });
});
