import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ShopScreen } from '../src/screens/ShopScreen';
import { useAppStore } from '../src/state/useAppStore';

const clients: QueryClient[] = [];
function renderShop() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <ShopScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />
    </QueryClientProvider>,
  );
}
beforeEach(() => useAppStore.getState().resetDemo());
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('ShopScreen', () => {
  it('has no purchase button: the call to action is disabled and says "Bientôt"', () => {
    renderShop();
    const cta = screen.getByTestId('shop-cta');
    expect(cta.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('Bientôt disponible')).toBeTruthy();
    expect(screen.getByTestId('shop-soon')).toBeTruthy();
  });

  it('never claims a secure payment, since there is no payment engine', () => {
    renderShop();
    expect(screen.queryByText(/Paiement sécurisé/)).toBeNull();
    expect(screen.queryByText(/C’est activé/)).toBeNull();
  });

  it('grants nothing locally, whatever is pressed', () => {
    renderShop();
    fireEvent.press(screen.getAllByText('♛ Premium')[0]!);
    fireEvent.press(screen.getAllByText('↯ Boost')[0]!);
    fireEvent.press(screen.getByTestId('shop-cta'));
    const state = useAppStore.getState();
    expect(state.subscription).toBe('free');
    expect(state.boosts).toBe(0);
    expect(state.invitationCredits).toBe(0);
  });

  it('promises no filters and no swiping, which the app does not have', () => {
    renderShop();
    expect(screen.queryByText(/Filtres avancés/)).toBeNull();
    expect(screen.queryByText(/[Ss]wipe/)).toBeNull();
    fireEvent.press(screen.getAllByText('↯ Boost')[0]!);
    expect(screen.queryByText(/swipes|Les rencontres/)).toBeNull();
  });

  it('says in demo mode that no purchase is possible', () => {
    renderShop();
    expect(screen.getByText(/aucun achat possible/)).toBeTruthy();
  });
});
