import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TecapFloatingTabBar } from '../src/components/TecapFloatingTabBar';
import { useAppStore } from '../src/state/useAppStore';
import { gradients } from '../src/theme';

const mockUnread = jest.fn();
const mockTap = jest.fn();

jest.mock('../src/lib/haptics', () => ({ tapFeedback: (...a: unknown[]) => mockTap(...a) }));

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchUnreadMessageCount: (...a: unknown[]) => mockUnread(...a),
  subscribeToMessages: () => () => undefined,
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const names = ['HomeTab', 'OutingsTab', 'MessagesTab', 'ProfileTab', 'ShopTab'];
const stateFor = (activeIndex: number, nested?: string) => ({
  index: activeIndex,
  routes: names.map((name, i) => ({
    key: name,
    name,
    state:
      name === 'MessagesTab' && nested
        ? { index: 1, routes: [{ name: 'MessagesHome' }, { name: nested }] }
        : undefined,
    ...(i === activeIndex ? {} : {}),
  })),
});

const clients: QueryClient[] = [];
function renderBar(state: ReturnType<typeof stateFor>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>
        <TecapFloatingTabBar state={state} navigation={{ navigate: jest.fn() }} />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.getState().resetDemo();
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('TecapFloatingTabBar', () => {
  it('shows the five tabs with visible labels, Home first', async () => {
    mockUnread.mockResolvedValue(0);
    renderBar(stateFor(0));
    for (const label of ['Home', 'Sorties', 'Messages', 'Profil', 'Boutique'])
      expect(await screen.findByText(label)).toBeTruthy();
    expect(screen.queryByText('Découvrir')).toBeNull();
  });

  it('steps aside for a conversation opened from another tab, before its stack has a state', () => {
    mockUnread.mockResolvedValue(0);
    const state = stateFor(2);
    state.routes[2] = { ...state.routes[2]!, params: { screen: 'Conversation' } } as never;
    renderBar(state);
    expect(screen.queryByText('Messages')).toBeNull();
  });

  it('badges the Messages tab with the number of unread messages, not notifications', async () => {
    mockUnread.mockResolvedValue(3);
    renderBar(stateFor(0));
    expect(await screen.findByText('3')).toBeTruthy();
    expect(screen.getByLabelText('Messages, 3 messages non lus')).toBeTruthy();
  });

  it('caps the badge at 9+', async () => {
    mockUnread.mockResolvedValue(25);
    renderBar(stateFor(0));
    expect(await screen.findByText('9+')).toBeTruthy();
  });

  it('shows no badge when everything is read', async () => {
    mockUnread.mockResolvedValue(0);
    renderBar(stateFor(0));
    await screen.findByText('Messages');
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.getByLabelText('Messages')).toBeTruthy();
  });

  it('gives the whole bottom of the screen to the composer inside a conversation', async () => {
    mockUnread.mockResolvedValue(0);
    renderBar(stateFor(2, 'Conversation'));
    expect(screen.queryByText('Sorties')).toBeNull();
  });

  it('tops the bar with one line, edge to edge and solid at both ends', async () => {
    mockUnread.mockResolvedValue(0);
    renderBar(stateFor(0));
    const line = StyleSheet.flatten((await screen.findByTestId('tab-bar-line')).props.style);
    expect(line).toEqual({ alignSelf: 'stretch', height: 2 });
    for (const color of gradients.barLine) expect(color).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it('gives a light tap in the hand when the tab changes, and only then', async () => {
    mockUnread.mockResolvedValue(0);
    renderBar(stateFor(0));
    fireEvent.press(await screen.findByLabelText('Home'));
    expect(mockTap).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText('Sorties'));
    expect(mockTap).toHaveBeenCalledTimes(1);
  });

  it('keeps the bar on the conversation list', async () => {
    mockUnread.mockResolvedValue(0);
    renderBar(stateFor(2, 'MessagesHome'));
    expect(await screen.findByText('Sorties')).toBeTruthy();
  });
});
