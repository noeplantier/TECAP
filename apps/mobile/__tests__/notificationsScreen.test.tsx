import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NotificationsScreen } from '../src/screens/NotificationsScreen';

const mock = {
  fetchNotificationsPage: jest.fn(),
  deleteNotification: jest.fn(),
  deleteAllNotifications: jest.fn(),
  markNotificationsRead: jest.fn(),
};
jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchNotificationsPage: (...a: unknown[]) => mock.fetchNotificationsPage(...a),
  deleteNotification: (...a: unknown[]) => mock.deleteNotification(...a),
  deleteAllNotifications: (...a: unknown[]) => mock.deleteAllNotifications(...a),
  markNotificationsRead: (...a: unknown[]) => mock.markNotificationsRead(...a),
  subscribeToNotifications: () => Promise.resolve(() => undefined),
}));

const row = (id: string, title: string) => ({
  id,
  user_id: 'me',
  type: 'system',
  title,
  body: `corps ${title}`,
  data: {},
  read_at: null,
  created_at: new Date().toISOString(),
});
const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];
function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <NotificationsScreen navigation={navigation} />
    </QueryClientProvider>,
  );
}
let rows = [row('n1', 'Premier'), row('n2', 'Deuxième')];
beforeEach(() => {
  jest.clearAllMocks();
  rows = [row('n1', 'Premier'), row('n2', 'Deuxième')];
  mock.fetchNotificationsPage.mockImplementation(async () => ({ items: rows, nextCursor: null }));
  mock.markNotificationsRead.mockResolvedValue(undefined);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('NotificationsScreen (backend)', () => {
  it('deletes one notification, and only removes it once the server did', async () => {
    mock.deleteNotification.mockImplementation(async (id: string) => {
      rows = rows.filter((item) => item.id !== id);
    });
    renderScreen();
    fireEvent.press(await screen.findByTestId('delete-notification-n1'));
    await waitFor(() => expect(mock.deleteNotification).toHaveBeenCalledWith('n1'));
    await waitFor(() => expect(screen.queryByText('Premier')).toBeNull());
    expect(screen.getByText('Deuxième')).toBeTruthy();
  });

  it('keeps the notification and says so when the delete fails', async () => {
    mock.deleteNotification.mockRejectedValue(new TypeError('Network request failed'));
    renderScreen();
    fireEvent.press(await screen.findByTestId('delete-notification-n1'));
    expect(await screen.findByText(/La notification n’a pas été supprimée/)).toBeTruthy();
    expect(screen.getByText('Premier')).toBeTruthy();
  });

  it('asks for confirmation before deleting everything, and can be cancelled', async () => {
    mock.deleteAllNotifications.mockImplementation(async () => {
      rows = [];
    });
    renderScreen();
    fireEvent.press(await screen.findByTestId('delete-all'));
    expect(mock.deleteAllNotifications).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Annuler'));
    expect(screen.queryByTestId('delete-all-confirm')).toBeNull();
    fireEvent.press(screen.getByTestId('delete-all'));
    fireEvent.press(screen.getByTestId('delete-all-yes'));
    expect(await screen.findByText('Tout est calme pour l’instant')).toBeTruthy();
    expect(mock.deleteAllNotifications).toHaveBeenCalledTimes(1);
  });

  it('loads older notifications page by page', async () => {
    mock.fetchNotificationsPage.mockImplementation(async (before?: string | null) =>
      before
        ? { items: [row('n3', 'Ancienne')], nextCursor: null }
        : { items: rows, nextCursor: '2026-12-01T00:00:00Z' },
    );
    renderScreen();
    fireEvent.press(await screen.findByTestId('load-more'));
    expect(await screen.findByText('Ancienne')).toBeTruthy();
    expect(mock.fetchNotificationsPage).toHaveBeenCalledWith('2026-12-01T00:00:00Z');
    await waitFor(() => expect(screen.queryByTestId('load-more')).toBeNull());
  });
});
