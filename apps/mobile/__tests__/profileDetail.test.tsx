import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { demoProfiles } from '../src/lib/demo';
import { queryKeys } from '../src/hooks/queryKeys';
import { ProfileDetailScreen } from '../src/screens/ProfileDetailScreen';

const mockBlock = jest.fn();
const mockQuota = jest.fn();

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  blockProfile: (...a: unknown[]) => mockBlock(...a),
  fetchLikeQuota: () => mockQuota(),
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const card = {
  id: 'real-1',
  name: 'Camille',
  age: 29,
  city: 'Saint-Brieuc',
  photo: '',
  gender: 'x',
  seeking: 'x',
  bio: 'Vraie personne',
  interests: [],
  tags: [],
  distance: 'moins de 5 km',
  gallery: [],
  willMatchOnLike: false,
};
const clients: QueryClient[] = [];
function renderDetail(cached: boolean, profileId = 'real-1') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  if (cached) client.setQueryData(queryKeys.discover, [card]);
  return render(
    <QueryClientProvider client={client}>
      <ProfileDetailScreen navigation={navigation} route={{ params: { profileId } }} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  mockQuota.mockResolvedValue({ premium: false, limit: 25, remaining: 3 });
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('ProfileDetailScreen (backend)', () => {
  it('shows the real profile from the deck', () => {
    renderDetail(true);
    expect(screen.getByText('Camille, 29')).toBeTruthy();
    expect(screen.getByText('Vraie personne')).toBeTruthy();
  });

  it('never shows a demo person in place of an unknown profile', () => {
    renderDetail(false, 'unknown');
    expect(screen.getByText('Profil indisponible')).toBeTruthy();
    expect(screen.queryByText(new RegExp(demoProfiles[0]!.name))).toBeNull();
  });

  it('does not block with a single tap on the options button', () => {
    renderDetail(true);
    fireEvent.press(screen.getByLabelText('Options : signaler ou bloquer'));
    expect(mockBlock).not.toHaveBeenCalled();
    expect(screen.getByText('Signaler')).toBeTruthy();
    expect(screen.getByText('Bloquer Camille')).toBeTruthy();
  });

  it('says how many free likes the server has left', async () => {
    renderDetail(true);
    expect(await screen.findByText('3 likes gratuits restants sur 25')).toBeTruthy();
  });

  it('says a Premium member has no limit', async () => {
    mockQuota.mockResolvedValue({ premium: true, limit: null, remaining: null });
    renderDetail(true);
    expect(await screen.findByText('Likes illimités')).toBeTruthy();
  });

  it('hides the local-only invitation shortcut in backend mode', () => {
    renderDetail(true);
    expect(screen.queryByText(/On se capte ce soir/)).toBeNull();
  });
});
