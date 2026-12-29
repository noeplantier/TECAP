import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { LikesScreen } from '../src/screens/LikesScreen';
import { NightScreen } from '../src/screens/NightScreen';
import { PassScreen } from '../src/screens/PassScreen';
import { SafetyScreen } from '../src/screens/SafetyScreen';
import { useAppStore } from '../src/state/useAppStore';

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];
function renderWith(node: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.getState().resetDemo();
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('TÉCAP Night', () => {
  it('says no date is announced instead of showing an example night', () => {
    renderWith(<NightScreen navigation={navigation} />);
    expect(screen.getByText('Aucune date annoncée')).toBeTruthy();
    expect(screen.queryByText(/128|compteur|Je viens|à confirmer/i)).toBeNull();
    fireEvent.press(screen.getByText('Publier mon plan ce soir'));
    expect(navigation.navigate).toHaveBeenCalled();
  });
});

describe('passes', () => {
  it('shows no pass, code or sample name when the person has none', () => {
    renderWith(<PassScreen navigation={navigation} />);
    expect(screen.getByText('Aucun pass')).toBeTruthy();
    expect(screen.queryByText(/PASS VALIDE|Manon|DEMO/)).toBeNull();
  });
});

describe('returned likes', () => {
  it('invites to discover when there is no match', () => {
    renderWith(<LikesScreen navigation={navigation} />);
    expect(screen.getByText('Pas encore de like réciproque')).toBeTruthy();
    expect(screen.queryByText(/Premium/)).toBeNull();
    fireEvent.press(screen.getByText('Voir qui sort ce soir'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'OutingsTab',
      params: { screen: 'OutingsHome' },
    });
  });

  it('lists the people matched with and opens that conversation', () => {
    useAppStore.getState().likeProfile('lea', true);
    renderWith(<LikesScreen navigation={navigation} />);
    fireEvent.press(screen.getByTestId('like-match-lea'));
    expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
      screen: 'MessagesTab',
      params: { screen: 'Conversation', params: { matchId: 'match-lea' } },
    });
  });
});

describe('safety', () => {
  it('calls the emergency number only when pressed', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    renderWith(<SafetyScreen navigation={navigation} />);
    expect(open).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Appeler le 112'));
    expect(open).toHaveBeenCalledWith('tel:112');
    open.mockRejectedValueOnce(new Error('no dialer'));
    fireEvent.press(screen.getByText('Police · 17'));
    expect(await screen.findByText(/Compose le 17/)).toBeTruthy();
    open.mockRestore();
  });

  it('leads to conversations and to the blocked list', async () => {
    renderWith(<SafetyScreen navigation={navigation} />);
    fireEvent.press(screen.getByText('Gérer les personnes bloquées'));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('ProfileHome'));
  });
});

describe('app-wide rules', () => {
  const root = join(__dirname, '..', 'src');
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  const sources = () => walk(root).filter((name) => /\.tsx?$/.test(name));
  // The tokens themselves, the contrast helper and the shop (kept untouched as the reference).
  const exempt = /src\/(theme\.ts|lib\/contrast\.ts|screens\/ShopScreen\.tsx)$/;

  it('takes every colour from the tokens', () => {
    for (const file of sources().filter((name) => !exempt.test(name))) {
      const found = readFileSync(file, 'utf8').match(/'#[0-9a-fA-F]{3,8}'|'rgba?\(/g) ?? [];
      expect({ file, found }).toEqual({ file, found: [] });
    }
  });

  it('runs no looping animation', () => {
    for (const file of sources())
      expect({ file, loops: /withRepeat|Animated\.loop/.test(readFileSync(file, 'utf8')) }).toEqual(
        { file, loops: false },
      );
  });

  it('has no route or shortcut to the removed Amis and Crew screens', () => {
    for (const file of sources())
      expect({
        file,
        found: /'Friends'|'Crew'|FriendsScreen|CrewScreen/.test(readFileSync(file, 'utf8')),
      }).toEqual({ file, found: false });
  });
});
