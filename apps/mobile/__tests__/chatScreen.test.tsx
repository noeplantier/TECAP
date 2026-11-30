import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ChatScreen } from '../src/screens/ChatScreen';
import { SessionProvider } from '../src/state/SessionProvider';
import { useOutbox } from '../src/state/useOutbox';
import type { ChatMessageRecord } from '../src/services/chat';
import type { CatchRequest } from '../src/services/invitations';

// The first render of the screen is slow on a cold start; give async queries more time.
configure({ asyncUtilTimeout: 8000 });

const mockServices = {
  fetchMessagesPage: jest.fn(),
  fetchMatchProfile: jest.fn(),
  listCatchRequests: jest.fn(),
  sendMessage: jest.fn(),
  markConversationRead: jest.fn(),
  respondToCatchRequest: jest.fn(),
  blockProfile: jest.fn(),
  reportProfile: jest.fn(),
};

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
}));
jest.mock('../src/lib/runtime', () => ({
  isBackendEnabled: true,
  isDemoMode: false,
  isMisconfigured: false,
  appMode: 'backend',
}));
jest.mock('../src/services', () => ({
  ...jest.requireActual('../src/services'),
  fetchMessagesPage: (...a: unknown[]) => mockServices.fetchMessagesPage(...a),
  fetchMatchProfile: (...a: unknown[]) => mockServices.fetchMatchProfile(...a),
  listCatchRequests: (...a: unknown[]) => mockServices.listCatchRequests(...a),
  sendMessage: (...a: unknown[]) => mockServices.sendMessage(...a),
  markConversationRead: (...a: unknown[]) => mockServices.markConversationRead(...a),
  respondToCatchRequest: (...a: unknown[]) => mockServices.respondToCatchRequest(...a),
  blockProfile: (...a: unknown[]) => mockServices.blockProfile(...a),
  reportProfile: (...a: unknown[]) => mockServices.reportProfile(...a),
  subscribeToConversation: () => () => undefined,
  subscribeToTable: () => () => undefined,
  getCurrentSession: () => Promise.resolve({ user: { id: 'me', email: 'me@example.test' } }),
  onAuthChange: () => () => undefined,
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const partner = {
  id: 'partner',
  name: 'Léa',
  age: 27,
  city: 'Saint-Brieuc',
  photo: '',
  gender: 'femme',
  seeking: 'both',
  bio: '',
  interests: [],
  tags: [],
  distance: 'Match TÉCAP',
  gallery: [],
  willMatchOnLike: false,
};
const record = (
  id: string,
  at: string,
  senderId: string,
  extra: Partial<ChatMessageRecord> = {},
): ChatMessageRecord => ({
  id,
  matchId: 'm1',
  senderId,
  body: `texte ${id}`,
  createdAt: at,
  readAt: null,
  clientMessageId: null,
  ...extra,
});
const invitation = (extra: Partial<CatchRequest> = {}): CatchRequest => ({
  id: 'r1',
  matchId: 'm1',
  senderId: 'partner',
  receiverId: 'me',
  intent: 'verre',
  venue: 'Le Chai',
  status: 'pending',
  expiresAt: '2999-01-01T00:00:00Z',
  createdAt: '2026-11-29T09:30:00Z',
  ...extra,
});

const clients: QueryClient[] = [];
function renderChat() {
  const client = new QueryClient({
    // Mutation results are garbage-collected at once so no 5-minute timer keeps Jest alive.
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: 0 },
    },
  });
  clients.push(client);
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>
        <SessionProvider>
          <ChatScreen navigation={navigation} route={{ params: { matchId: 'm1' } }} />
        </SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useOutbox.getState().clear();
  mockServices.fetchMatchProfile.mockResolvedValue(partner);
  mockServices.listCatchRequests.mockResolvedValue([]);
  mockServices.markConversationRead.mockResolvedValue(1);
  mockServices.fetchMessagesPage.mockResolvedValue({
    messages: [
      record('b', '2026-11-29T10:00:00Z', 'partner'),
      record('a', '2026-11-29T09:00:00Z', 'me', { readAt: '2026-11-29T09:05:00Z' }),
    ],
    nextCursor: null,
  });
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

const typeAndSend = async (text: string) => {
  fireEvent.changeText(await screen.findByTestId('composer-input'), text);
  fireEvent.press(screen.getByLabelText('Envoyer'));
};

describe('ChatScreen (backend)', () => {
  it('shows the thread with the partner header and reports reading once', async () => {
    renderChat();
    expect(await screen.findByText('texte b')).toBeTruthy();
    expect(screen.getByText('texte a')).toBeTruthy();
    expect(screen.getByText('Léa, 27')).toBeTruthy();
    expect(screen.getByText(/Lu/)).toBeTruthy();
    await waitFor(() => expect(mockServices.markConversationRead).toHaveBeenCalledTimes(1));
    expect(mockServices.markConversationRead).toHaveBeenCalledWith('m1');
  });

  it('sends optimistically: the message shows at once, then as sent', async () => {
    let resolve: (value: ChatMessageRecord) => void = () => undefined;
    mockServices.sendMessage.mockReturnValue(new Promise((r) => (resolve = r)));
    renderChat();
    await typeAndSend('on se voit ?');
    expect(await screen.findByText('on se voit ?')).toBeTruthy();
    expect(screen.getByText(/Envoi…/)).toBeTruthy();
    expect(screen.getByTestId('composer-input').props.value).toBe('');
    const call = mockServices.sendMessage.mock.calls[0]![0];
    await act(async () => {
      resolve(
        record('srv', '2026-11-29T11:00:00Z', 'me', {
          body: 'on se voit ?',
          clientMessageId: call.clientMessageId,
        }),
      );
    });
    await waitFor(() => expect(screen.queryByText(/Envoi…/)).toBeNull());
    expect(screen.getAllByText('on se voit ?')).toHaveLength(1);
    expect(screen.getByText(/Envoyé/)).toBeTruthy();
  });

  it('keeps a failed message, offers retry with the same key, and shows it once when it works', async () => {
    mockServices.sendMessage
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockImplementationOnce(async (input: { body: string; clientMessageId: string }) =>
        record('srv', '2026-11-29T11:00:00Z', 'me', {
          body: input.body,
          clientMessageId: input.clientMessageId,
        }),
      );
    renderChat();
    await typeAndSend('premier essai');
    expect(await screen.findByText(/Non envoyé/)).toBeTruthy();
    expect(screen.getByText('premier essai')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Réessayer d’envoyer ce message'));
    await waitFor(() => expect(screen.queryByText(/Non envoyé/)).toBeNull());
    const keys = mockServices.sendMessage.mock.calls.map(([input]) => input.clientMessageId);
    expect(keys[0]).toBe(keys[1]);
    expect(screen.getAllByText('premier essai')).toHaveLength(1);
  });

  it('lets a failed message be discarded', async () => {
    mockServices.sendMessage.mockRejectedValue(new TypeError('Network request failed'));
    renderChat();
    await typeAndSend('à jeter');
    fireEvent.press(await screen.findByLabelText('Supprimer ce message non envoyé'));
    await waitFor(() => expect(screen.queryByText('à jeter')).toBeNull());
  });

  it('does not send an empty message', async () => {
    renderChat();
    fireEvent.changeText(await screen.findByTestId('composer-input'), '   ');
    fireEvent.press(screen.getByLabelText('Envoyer'));
    expect(mockServices.sendMessage).not.toHaveBeenCalled();
  });

  it('loads older messages when the list reaches its end, using the cursor', async () => {
    const page = Array.from({ length: 30 }, (_, i) =>
      record(`m${i}`, `2026-11-29T10:${String(59 - i).padStart(2, '0')}:00Z`, 'partner', {
        readAt: 'x',
      }),
    );
    mockServices.fetchMessagesPage
      .mockResolvedValueOnce({ messages: page, nextCursor: { at: page[29]!.createdAt, id: 'm29' } })
      .mockResolvedValueOnce({
        messages: [record('older', '2026-11-28T10:00:00Z', 'partner', { readAt: 'x' })],
        nextCursor: null,
      });
    renderChat();
    await screen.findByTestId('message-list');
    await waitFor(() => expect(mockServices.fetchMessagesPage).toHaveBeenCalledTimes(1));
    await act(async () => {
      fireEvent(screen.getByTestId('message-list'), 'endReached');
    });
    await waitFor(() => expect(mockServices.fetchMessagesPage).toHaveBeenCalledTimes(2));
    expect(mockServices.fetchMessagesPage).toHaveBeenLastCalledWith('m1', {
      at: page[29]!.createdAt,
      id: 'm29',
    });
  });

  it('shows an invitation card and lets the receiver accept it', async () => {
    mockServices.listCatchRequests.mockResolvedValue([invitation()]);
    mockServices.respondToCatchRequest.mockResolvedValue(invitation({ status: 'accepted' }));
    renderChat();
    expect(await screen.findByText('Léa te propose')).toBeTruthy();
    expect(screen.getByText(/Aucun rendez-vous n’est garanti/)).toBeTruthy();
    fireEvent.press(screen.getByText('Accepter'));
    await waitFor(() =>
      expect(mockServices.respondToCatchRequest).toHaveBeenCalledWith({
        requestId: 'r1',
        status: 'accepted',
        alternativeMessage: undefined,
      }),
    );
    expect(await screen.findByText('Tu as accepté')).toBeTruthy();
  });

  it('does not let anyone answer an expired invitation, and does not show answer buttons to the sender', async () => {
    mockServices.listCatchRequests.mockResolvedValue([
      invitation({ id: 'r-expired', status: 'expired' }),
      invitation({
        id: 'r-mine',
        senderId: 'me',
        receiverId: 'partner',
        createdAt: '2026-11-29T09:45:00Z',
      }),
    ]);
    renderChat();
    expect(await screen.findByText('Cette invitation a expiré')).toBeTruthy();
    expect(screen.queryByText('Accepter')).toBeNull();
    expect(screen.getByText(/En attente de la réponse de Léa/)).toBeTruthy();
  });

  it('says so when answering an invitation fails, instead of showing it as answered', async () => {
    mockServices.listCatchRequests.mockResolvedValue([invitation()]);
    mockServices.respondToCatchRequest.mockRejectedValue(new TypeError('Network request failed'));
    renderChat();
    fireEvent.press(await screen.findByText('Pas ce soir'));
    expect(await screen.findByText(/Connexion impossible/)).toBeTruthy();
    expect(screen.getByText('Accepter')).toBeTruthy();
  });

  it('blocks from the conversation menu after a confirmation, then leaves the conversation', async () => {
    mockServices.blockProfile.mockResolvedValue(undefined);
    renderChat();
    fireEvent.press(
      await screen.findByLabelText('Options de la conversation : signaler ou bloquer'),
    );
    fireEvent.press(screen.getByText('Bloquer Léa'));
    expect(mockServices.blockProfile).not.toHaveBeenCalled();
    expect(screen.getByText(/Elle n’est pas prévenue|n’est pas prévenue/)).toBeTruthy();
    fireEvent.press(screen.getByText('Bloquer Léa'));
    await waitFor(() => expect(mockServices.blockProfile).toHaveBeenCalledWith('partner'));
    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  });

  it('tells the person when blocking failed instead of leaving silently', async () => {
    mockServices.blockProfile.mockRejectedValue(new TypeError('Network request failed'));
    renderChat();
    fireEvent.press(
      await screen.findByLabelText('Options de la conversation : signaler ou bloquer'),
    );
    fireEvent.press(screen.getByText('Bloquer Léa'));
    fireEvent.press(screen.getByText('Bloquer Léa'));
    expect(await screen.findByText(/n’a pas été bloqué/)).toBeTruthy();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('reports with a reason and confirms only after the server accepted it', async () => {
    mockServices.reportProfile.mockResolvedValue('report-1');
    renderChat();
    fireEvent.press(
      await screen.findByLabelText('Options de la conversation : signaler ou bloquer'),
    );
    fireEvent.press(screen.getByText('Signaler'));
    fireEvent.press(screen.getByText('Harcèlement ou comportement déplacé'));
    await waitFor(() =>
      expect(mockServices.reportProfile).toHaveBeenCalledWith({
        targetId: 'partner',
        reason: 'harassment',
      }),
    );
    expect(await screen.findByText('Merci, c’est noté')).toBeTruthy();
  });

  it('does not claim a report was sent when it failed', async () => {
    mockServices.reportProfile.mockRejectedValue(new TypeError('Network request failed'));
    renderChat();
    fireEvent.press(
      await screen.findByLabelText('Options de la conversation : signaler ou bloquer'),
    );
    fireEvent.press(screen.getByText('Signaler'));
    fireEvent.press(screen.getByText('Spam ou arnaque'));
    expect(await screen.findByText(/signalement n’a pas été envoyé/)).toBeTruthy();
    expect(screen.queryByText('Merci, c’est noté')).toBeNull();
  });

  it('says the conversation is unavailable when it is hidden, with no stand-in partner', async () => {
    mockServices.fetchMatchProfile.mockRejectedValue(
      Object.assign(new Error('x'), { name: 'ConversationUnavailableError' }),
    );
    renderChat();
    expect(await screen.findByText('Conversation indisponible')).toBeTruthy();
    expect(screen.getByText('Cette conversation n’est plus disponible.')).toBeTruthy();
    expect(screen.queryByTestId('composer-input')).toBeNull();
  });
});
