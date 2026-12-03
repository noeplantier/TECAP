import 'react-native-gesture-handler/jestSetup';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DiscoverScreen } from '../src/screens/DiscoverScreen';
import { useAppStore, FREE_LIKE_LIMIT } from '../src/state/useAppStore';

// The shipped mock has no useReducedMotion; with it off, swipe animations complete synchronously.
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => false,
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <DiscoverScreen navigation={navigation} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.getState().resetDemo();
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('DiscoverScreen — illustrated layout', () => {
  it('has one primary action on the card, named after the person', () => {
    renderScreen();
    const like = screen.getByTestId('discover-like');
    expect(like).toBeTruthy();
    expect(screen.getAllByLabelText('J’aime')).toHaveLength(1);
    expect(screen.getByText(/^J’aime \S+/)).toBeTruthy();
    expect(screen.getByText('Voir la fiche complète')).toBeTruthy();
  });

  it('shows the next people as photo cards and opens their profile', () => {
    renderScreen();
    expect(screen.getByText('À découvrir ensuite')).toBeTruthy();
    const card = screen.getAllByTestId(/^up-next-/)[0]!;
    fireEvent.press(card);
    expect(navigation.navigate).toHaveBeenCalledWith('ProfileDetail', {
      profileId: card.props.testID.replace('up-next-', ''),
    });
  });

  it('shows no partner section when nothing real is published (demo has none)', () => {
    renderScreen();
    expect(screen.queryByTestId('partner-feed')).toBeNull();
  });
});

describe('DiscoverScreen (demo mode)', () => {
  it('shows a full profile card with the actions as real buttons', () => {
    renderScreen();
    expect(screen.getByLabelText('J’aime')).toBeTruthy();
    expect(screen.getByLabelText('Passer')).toBeTruthy();
    expect(screen.getByLabelText('Filtres')).toBeTruthy();
    expect(screen.getByText(/likes? restants? sur 25|likes gratuits/i)).toBeTruthy();
  });

  it('records a like and a pass as the same business action as the gesture', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('J’aime'));
    expect(useAppStore.getState().likedProfileIds).toHaveLength(1);
    fireEvent.press(screen.getByLabelText('Passer'));
    expect(useAppStore.getState().passedProfileIds).toHaveLength(1);
    const { likedProfileIds, passedProfileIds } = useAppStore.getState();
    expect(new Set([...likedProfileIds, ...passedProfileIds]).size).toBe(2);
  });

  it('locks the like button and explains why once the free likes are used', () => {
    const now = Date.now();
    useAppStore.setState({
      likeTimestamps: Array.from({ length: FREE_LIKE_LIMIT }, (_, i) => now - i * 1000),
    });
    renderScreen();
    expect(screen.getByText('Tes 25 likes gratuits sont utilisés')).toBeTruthy();
    expect(screen.getByLabelText('J’aime, indisponible : likes gratuits utilisés')).toBeTruthy();
    // Passing stays free.
    fireEvent.press(screen.getByLabelText('Passer'));
    expect(useAppStore.getState().passedProfileIds).toHaveLength(1);
    expect(useAppStore.getState().likedProfileIds).toHaveLength(0);
  });

  it('shows a useful empty state when the filters leave nobody, and the way to edit them', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Filtres'));
    // Move the minimum age above every demo profile.
    for (let i = 0; i < 70; i += 1)
      fireEvent.press(screen.getByLabelText('Âge minimum : augmenter'));
    fireEvent.press(screen.getByText('Appliquer'));
    expect(screen.getByText('Tu as tout vu pour le moment')).toBeTruthy();
    expect(screen.getByLabelText('Filtres, 1 actif')).toBeTruthy();
    expect(screen.getByText('Modifier mes filtres')).toBeTruthy();
    fireEvent.press(screen.getByText('Qui sort ce soir ?'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'OutingsTab',
      params: { screen: 'OutingsHome' },
    });
  });
});
