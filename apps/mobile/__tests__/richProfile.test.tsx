import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { MyTecapRecap } from '../src/components/profile/MyTecapRecap';
import { PhotoCaptions } from '../src/components/profile/PhotoCaptions';
import { ProfileStory } from '../src/components/profile/ProfileStory';
import { FAVORITE_OUTING_CHOICES, INTEREST_CHOICES } from '../src/lib/profileFields';
import { storyPhotos } from '../src/lib/profileStory';

const mock = { fetchMyVisitedPlaces: jest.fn() };
jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchMyVisitedPlaces: () => mock.fetchMyVisitedPlaces(),
  fetchLaunchAreas: () => Promise.resolve([]),
  fetchPointsOfInterest: () =>
    Promise.resolve([
      {
        id: 'p1',
        city_slug: 'saint-brieuc',
        category: 'concert',
        name: 'La Salle',
        subtitle: 'Concert',
        description: '',
        latitude: 48.5,
        longitude: -2.7,
        participant_count: 0,
        accent: 'pink',
        icon: '♫',
        is_premium: false,
        starts_at: null,
        action: 'outings',
      },
    ]),
  fetchHotspots: () => Promise.resolve([]),
}));

const clients: QueryClient[] = [];
function renderWith(node: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
beforeEach(() => {
  jest.clearAllMocks();
  mock.fetchMyVisitedPlaces.mockResolvedValue([]);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('allowed values', () => {
  it('match what the database accepts (migration 0018)', () => {
    const sql = readFileSync(
      join(__dirname, '..', '..', '..', 'supabase', 'migrations', '0018_rich_profiles.sql'),
      'utf8',
    );
    for (const value of [...INTEREST_CHOICES, ...FAVORITE_OUTING_CHOICES])
      expect(sql).toContain(`'${value}'`);
    const interests = sql.slice(sql.indexOf('interests <@ array['), sql.indexOf(']::text[]'));
    expect(interests.match(/'[^']+'/g)).toHaveLength(INTEREST_CHOICES.length);
  });
});

describe('storyPhotos', () => {
  it('puts the main photo first, once, even with a different signed token', () => {
    const result = storyPhotos('https://x/a.jpg?token=1', [
      { url: 'https://x/b.jpg?token=2', caption: 'B' },
      { url: 'https://x/a.jpg?token=3', caption: 'A' },
    ]);
    expect(result.map((photo) => photo.caption)).toEqual(['A', 'B']);
    expect(result[0]!.url).toBe('https://x/a.jpg?token=1');
  });
});

describe('ProfileStory', () => {
  const base = { name: 'Léa', age: 26, city: 'Saint-Brieuc', bio: '', interests: [], photos: [] };

  it('shows each photo with its words and only the information that was filled in', () => {
    render(
      <ProfileStory
        {...base}
        occupation='Architecte'
        interests={['Surf']}
        favoritePlaces={['Le Chai']}
        photos={[
          { url: 'a', caption: 'En mer' },
          { url: 'b', caption: '' },
        ]}
      />,
    );
    expect(screen.getByText('En mer')).toBeTruthy();
    expect(screen.getByText('Architecte')).toBeTruthy();
    expect(screen.getByTestId('story-interests')).toBeTruthy();
    expect(screen.getByTestId('story-places')).toBeTruthy();
    expect(screen.getByTestId('story-photo-1')).toBeTruthy();
    expect(screen.queryByText('Sortie préférée')).toBeNull();
  });

  it('leaves out empty blocks and falls back to the initial without a photo', () => {
    render(<ProfileStory {...base} />);
    expect(screen.queryByTestId('story-about')).toBeNull();
    expect(screen.queryByTestId('story-interests')).toBeNull();
    expect(screen.getByText('L')).toBeTruthy();
  });
});

describe('PhotoCaptions', () => {
  const photos = [{ path: 'me/a.jpg', url: 'a', caption: '' }];

  it('saves a caption only when it changed', async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(<PhotoCaptions photos={photos} onSave={onSave} />);
    expect(screen.queryByText('Enregistrer la légende')).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Légende de la photo 1'), '  En mer ');
    fireEvent.press(screen.getByText('Enregistrer la légende'));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('me/a.jpg', 'En mer'));
  });

  it('keeps the text and says so when the save fails', async () => {
    const onSave = jest.fn().mockRejectedValue(new Error('Pas enregistré.'));
    render(<PhotoCaptions photos={photos} onSave={onSave} />);
    fireEvent.changeText(screen.getByLabelText('Légende de la photo 1'), 'En mer');
    fireEvent.press(screen.getByText('Enregistrer la légende'));
    expect(await screen.findByText('Pas enregistré.')).toBeTruthy();
    expect(screen.getByDisplayValue('En mer')).toBeTruthy();
    expect(screen.getByText('Réessayer')).toBeTruthy();
  });
});

describe('MyTecapRecap', () => {
  it('says honestly what does not exist or has no data yet', async () => {
    renderWith(<MyTecapRecap city='Saint-Brieuc' favoriteOuting='' favoritePlaces={[]} />);
    expect(await screen.findByText('Aucun pass scanné pour l’instant.')).toBeTruthy();
    expect(screen.getByText('La liste d’amis n’existe pas encore dans TÉCAP.')).toBeTruthy();
    expect(screen.getByText('Aucun badge : TÉCAP n’en attribue pas encore.')).toBeTruthy();
    expect(screen.getByText('Choisis ta sortie préférée pour obtenir des idées.')).toBeTruthy();
  });

  it('lists scanned visits and ideas matching the favourite outing', async () => {
    mock.fetchMyVisitedPlaces.mockResolvedValue([
      { venue: 'Le Scan', eventName: 'Night', visitedAt: '2026-11-20T22:00:00Z' },
    ]);
    renderWith(
      <MyTecapRecap city='Saint-Brieuc' favoriteOuting='Concert' favoritePlaces={['Le Chai']} />,
    );
    expect(await screen.findByText(/Le Scan · Night/)).toBeTruthy();
    expect(await screen.findByText(/La Salle · Correspond à ton plan « Concert »/)).toBeTruthy();
    expect(screen.getByText('⌖ Le Chai')).toBeTruthy();
  });
});
