import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PeopleSection } from '../src/components/people/PeopleSection';
import { FREE_LIKE_LIMIT, useAppStore } from '../src/state/useAppStore';

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];

function renderPeople() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <PeopleSection navigation={navigation} />
    </QueryClientProvider>,
  );
}

const tiles = () => screen.getAllByTestId(/^person-/);

beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.getState().resetDemo();
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('people on Home (demo mode)', () => {
  it('opens a person’s page from their tile', () => {
    renderPeople();
    const tile = tiles()[0]!;
    fireEvent.press(tile);
    expect(navigation.navigate).toHaveBeenCalledWith('ProfileDetail', {
      profileId: tile.props.testID.replace('person-', ''),
    });
  });

  it('likes from the tile, says so and takes the person off the list', async () => {
    renderPeople();
    const id = tiles()[0]!.props.testID.replace('person-', '') as string;
    await act(async () => fireEvent.press(screen.getByTestId(`like-${id}`)));
    expect(useAppStore.getState().likedProfileIds).toEqual([id]);
    expect(screen.queryByTestId(`person-${id}`)).toBeNull();
  });

  it('shows a few people first, then all of them on request', () => {
    renderPeople();
    const first = tiles().length;
    fireEvent.press(screen.getByText(/^Voir les \d+ profils$/));
    expect(tiles().length).toBeGreaterThan(first);
    fireEvent.press(screen.getByText('Réduire'));
    expect(tiles()).toHaveLength(first);
  });

  it('explains why a like is refused once the free ones are used', async () => {
    const now = Date.now();
    useAppStore.setState({
      likeTimestamps: Array.from({ length: FREE_LIKE_LIMIT }, (_, i) => now - i * 1000),
    });
    renderPeople();
    expect(screen.getByText('Tes 25 likes gratuits sont utilisés')).toBeTruthy();
    const id = tiles()[0]!.props.testID.replace('person-', '') as string;
    await act(async () => fireEvent.press(screen.getByTestId(`like-${id}`)));
    expect(useAppStore.getState().likedProfileIds).toHaveLength(0);
    expect(screen.getByTestId(`person-${id}`)).toBeTruthy();
  });

  it('opens the filters', () => {
    renderPeople();
    fireEvent.press(screen.getByLabelText('Filtres'));
    expect(screen.getByText('Filtres', { exact: false })).toBeTruthy();
  });
});
