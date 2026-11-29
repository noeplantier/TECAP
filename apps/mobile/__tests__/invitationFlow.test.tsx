import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { InvitationFlowScreen } from '../src/screens/InvitationFlowScreen';

const mockSend = jest.fn();

jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  sendCatchRequest: (...a: unknown[]) => mockSend(...a),
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const sent = (id = 'r1') => ({
  id,
  matchId: 'm1',
  senderId: 'me',
  receiverId: 'p1',
  intent: 'verre',
  status: 'pending',
  expiresAt: '2999-01-01T00:00:00Z',
  createdAt: '2026-11-29T10:00:00Z',
});
const clients: QueryClient[] = [];
function renderFlow(
  params: Record<string, string> | undefined = { matchId: 'm1', profileName: 'Léa' },
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <InvitationFlowScreen navigation={navigation} route={{ params }} />
    </QueryClientProvider>,
  );
}
beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

describe('InvitationFlowScreen (backend)', () => {
  it('says what the invitation is and that nothing is guaranteed', () => {
    renderFlow();
    expect(screen.getByText('Invitation pour Léa')).toBeTruthy();
    expect(screen.getByText(/Aucun rendez-vous n’est garanti/)).toBeTruthy();
    expect(screen.getByText(/Valable 8 h/)).toBeTruthy();
  });

  it('sends the chosen intent with optional fields left empty, then returns to the conversation', async () => {
    mockSend.mockResolvedValue(sent());
    renderFlow();
    fireEvent.press(screen.getByText('Un concert'));
    fireEvent.press(screen.getByText('Envoyer l’invitation'));
    await waitFor(() => expect(mockSend).toHaveBeenCalledTimes(1));
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId: 'm1',
        intent: 'concert',
        venue: undefined,
        timeOption: undefined,
        message: undefined,
        clientRequestId: expect.any(String),
      }),
    );
    await waitFor(() =>
      expect(navigation.navigate).toHaveBeenCalledWith('MainTabs', {
        screen: 'MessagesTab',
        params: { screen: 'Conversation', params: { matchId: 'm1' } },
      }),
    );
  });

  it('sends the place, moment and word only when filled in', async () => {
    mockSend.mockResolvedValue(sent());
    renderFlow({ matchId: 'm1', profileName: 'Léa', venue: 'Le Chai' });
    fireEvent.press(screen.getByText('Vers 21 h'));
    fireEvent.changeText(screen.getByLabelText('Message facultatif'), '  Un verre ?  ');
    fireEvent.press(screen.getByText('Envoyer l’invitation'));
    await waitFor(() => expect(mockSend).toHaveBeenCalled());
    expect(mockSend.mock.calls[0]![0]).toMatchObject({
      venue: 'Le Chai',
      timeOption: 'Vers 21 h',
      message: 'Un verre ?',
    });
  });

  it('reuses the same key when sending is retried after a failure, and shows nothing as sent', async () => {
    mockSend
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(sent());
    renderFlow();
    fireEvent.press(screen.getByText('Envoyer l’invitation'));
    expect(await screen.findByText(/n’a pas été envoyée/)).toBeTruthy();
    expect(navigation.navigate).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Envoyer l’invitation'));
    await waitFor(() => expect(mockSend).toHaveBeenCalledTimes(2));
    const keys = mockSend.mock.calls.map(([input]) => input.clientRequestId);
    expect(keys[0]).toBe(keys[1]);
  });

  it('explains that an invitation is already pending', async () => {
    mockSend.mockRejectedValue(Object.assign(new Error('dup'), { code: '23505' }));
    renderFlow();
    fireEvent.press(screen.getByText('Envoyer l’invitation'));
    expect(await screen.findByText(/déjà en attente/)).toBeTruthy();
  });

  it('asks for a conversation first when none is given', () => {
    renderFlow({});
    expect(screen.getByText('Choisis d’abord une conversation')).toBeTruthy();
    expect(screen.queryByText('Envoyer l’invitation')).toBeNull();
  });
});
