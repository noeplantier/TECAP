import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { demoProfiles } from '../src/lib/demo';
import { EventsHubScreen } from '../src/screens/EventsHubScreen';
import { useAppStore } from '../src/state/useAppStore';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
}));
jest.mock('../src/components/MapCanvas', () => ({
  MapCanvas: () => null,
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];
function renderHub() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <EventsHubScreen navigation={navigation} />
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

describe('EventsHubScreen (demo)', () => {
  it('leads with the dominant call to action', () => {
    renderHub();
    const cta = screen.getByLabelText('T’as quoi de prévu ce soir ?');
    expect(cta).toBeTruthy();
    fireEvent.press(cta);
    expect(navigation.navigate).toHaveBeenCalledWith('EveningStatus');
  });

  it("shows the person's own status with its end time and lets them edit or remove it", () => {
    useAppStore.setState({
      outingStatus: {
        activityType: 'Concert',
        city: 'Saint-Brieuc',
        venue: 'Port du Légué',
        expiresAt: Date.now() + 3_600_000,
      },
    });
    renderHub();
    expect(screen.getByTestId('my-status')).toBeTruthy();
    expect(screen.getByText(/Concert · Port du Légué · jusqu’à \d{2}:\d{2}/)).toBeTruthy();
    expect(screen.getByLabelText('T’as quoi de prévu ce soir ? Modifier mon plan')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Modifier mon statut'));
    expect(navigation.navigate).toHaveBeenCalledWith('EveningStatus');
    fireEvent.press(screen.getByLabelText('Retirer mon statut'));
    expect(useAppStore.getState().outingStatus).toBeUndefined();
  });

  it('shows no status card when nothing is shared, or when it has expired', () => {
    renderHub();
    expect(screen.queryByTestId('my-status')).toBeNull();
    act(() => {
      useAppStore.setState({
        outingStatus: { activityType: 'Club', city: 'Saint-Brieuc', expiresAt: Date.now() - 1000 },
      });
    });
    expect(screen.queryByTestId('my-status')).toBeNull();
  });

  it('offers no empty "coming soon" shortcuts, and keeps the likes entry', () => {
    renderHub();
    expect(screen.queryByText(/Amis|Crew|Bientôt/)).toBeNull();
    expect(screen.getByText('♛ Tes likes réciproques')).toBeTruthy();
  });

  it('lists who goes out tonight and keeps the venue list', () => {
    renderHub();
    expect(screen.getByText('Qui sort ce soir ?')).toBeTruthy();
    expect(screen.getByText('Les lieux du soir')).toBeTruthy();
  });

  const goingOut = demoProfiles.filter((profile) => profile.status);
  const row = (profile: (typeof demoProfiles)[number]) => `${profile.name}, ${profile.age}`;

  it('shows six people, then everyone on request', () => {
    renderHub();
    const last = goingOut[goingOut.length - 1]!;
    expect(screen.queryByText(row(last))).toBeNull();
    fireEvent.press(screen.getByText(`Voir tout le monde (${goingOut.length})`));
    for (const profile of goingOut)
      expect(screen.getAllByText(row(profile)).length).toBeGreaterThan(0);
    fireEvent.press(screen.getByText('Réduire la liste'));
    expect(screen.queryByText(row(last))).toBeNull();
  });

  it('never lists someone the person has blocked', () => {
    const first = goingOut[0]!;
    useAppStore.getState().blockProfile(first.id);
    renderHub();
    expect(screen.queryByText(row(first))).toBeNull();
    expect(screen.getByText(`Voir tout le monde (${goingOut.length - 1})`)).toBeTruthy();
  });
});
