import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { NotificationsScreen } from '../src/screens/NotificationsScreen';
import { useAppStore } from '../src/state/useAppStore';

const clients: QueryClient[] = [];
function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <NotificationsScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  useAppStore.getState().resetDemo();
  useAppStore.getState().addNotification({ type: 'system', title: 'Un', body: 'a' });
  useAppStore.getState().addNotification({ type: 'system', title: 'Deux', body: 'b' });
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('NotificationsScreen (demo)', () => {
  it('deletes one, then all, from the local demo list', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Supprimer la notification Un'));
    expect(useAppStore.getState().notifications.map((n) => n.title)).toEqual(['Deux']);
    fireEvent.press(screen.getByTestId('delete-all'));
    fireEvent.press(screen.getByTestId('delete-all-yes'));
    expect(useAppStore.getState().notifications).toHaveLength(0);
  });
});
