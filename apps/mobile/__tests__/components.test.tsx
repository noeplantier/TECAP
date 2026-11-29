import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DemoBanner } from '../src/components/DemoBanner';
import { EmptyState, ErrorState } from '../src/components/StateViews';

const metrics = {
  frame: { x: 0, y: 0, width: 320, height: 640 },
  insets: { top: 20, left: 0, right: 0, bottom: 0 },
};

describe('demo banner', () => {
  it('is shown in demo mode and hidden otherwise', () => {
    const { rerender } = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <DemoBanner visible />
      </SafeAreaProvider>,
    );
    expect(screen.getByText(/MODE DÉMO/)).toBeTruthy();
    rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <DemoBanner visible={false} />
      </SafeAreaProvider>,
    );
    expect(screen.queryByText(/MODE DÉMO/)).toBeNull();
  });

  it('defaults to the real runtime mode, which is demo in tests', () => {
    render(
      <SafeAreaProvider initialMetrics={metrics}>
        <DemoBanner />
      </SafeAreaProvider>,
    );
    expect(screen.getByText(/MODE DÉMO/)).toBeTruthy();
  });
});

describe('state views', () => {
  it('offers a retry for a network error and calls it', () => {
    const onRetry = jest.fn();
    render(<ErrorState error={new TypeError('Network request failed')} onRetry={onRetry} />);
    expect(screen.getByText(/Connexion impossible/)).toBeTruthy();
    fireEvent.press(screen.getByText('Réessayer'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('does not offer a pointless retry when the session is gone', () => {
    render(<ErrorState error={{ status: 401, message: 'JWT expired' }} onRetry={jest.fn()} />);
    expect(screen.queryByText('Réessayer')).toBeNull();
    expect(screen.getByText(/session a expiré/)).toBeTruthy();
  });

  it('renders an empty state with its action', () => {
    const onPress = jest.fn();
    render(
      <EmptyState title='Rien ici' body='Reviens plus tard' action={{ label: 'Ok', onPress }} />,
    );
    expect(screen.getByText('Rien ici')).toBeTruthy();
    fireEvent.press(screen.getByText('Ok'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
