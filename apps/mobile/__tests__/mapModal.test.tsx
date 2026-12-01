import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { demoPois } from '../src/lib/mapData';
import { MapScreen } from '../src/screens/MapScreen';
import { useAppStore } from '../src/state/useAppStore';

jest.mock('../src/components/MapCanvas', () => ({
  MapCanvas: ({
    markers,
    onMarkerPress,
  }: {
    markers: Array<{ id: string; name: string }>;
    onMarkerPress?: (marker: never) => void;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use imports
    const { Pressable, Text } = require('react-native');
    return (
      <>
        {markers.map((marker) => (
          <Pressable
            key={marker.id}
            testID={`marker-${marker.id}`}
            onPress={() => onMarkerPress?.(marker as never)}
          >
            <Text>pin</Text>
          </Pressable>
        ))}
      </>
    );
  },
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const clients: QueryClient[] = [];
function renderMap() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <MapScreen navigation={navigation} />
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

describe('expanded map — event modal', () => {
  it('opens the card of the tapped marker, then of another one', () => {
    renderMap();
    const [first, second] = demoPois;
    expect(screen.queryByTestId('poi-modal')).toBeNull();
    fireEvent.press(screen.getByTestId(`marker-${first!.id}`));
    expect(screen.getByTestId('poi-modal-title').props.children).toBe(first!.name);
    fireEvent.press(screen.getByTestId('poi-modal-close'));
    expect(screen.queryByTestId('poi-modal-title')).toBeNull();
    fireEvent.press(screen.getByTestId(`marker-${second!.id}`));
    expect(screen.getByTestId('poi-modal-title').props.children).toBe(second!.name);
  });

  it('closes on a tap outside the card', () => {
    renderMap();
    fireEvent.press(screen.getByTestId(`marker-${demoPois[0]!.id}`));
    fireEvent.press(screen.getByLabelText('Fermer', { hidden: true }));
    expect(screen.queryByTestId('poi-modal-title')).toBeNull();
  });

  it('runs the card action and closes the card', () => {
    renderMap();
    const poi = demoPois.find((item) => item.action === 'outings' || item.action === 'invite')!;
    fireEvent.press(screen.getByTestId(`marker-${poi.id}`));
    fireEvent.press(screen.getByTestId('poi-modal-action'));
    expect(navigation.navigate).toHaveBeenCalled();
    expect(screen.queryByTestId('poi-modal-title')).toBeNull();
  });
});
