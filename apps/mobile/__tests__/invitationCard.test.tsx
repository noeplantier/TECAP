import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { InvitationCard } from '../src/components/chat/InvitationCard';
import type { CatchRequest } from '../src/services/invitations';

const request = (extra: Partial<CatchRequest> = {}): CatchRequest => ({
  id: 'r1',
  matchId: 'm1',
  senderId: 'partner',
  receiverId: 'me',
  intent: 'verre',
  venue: 'Le Chai',
  status: 'pending',
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  createdAt: new Date().toISOString(),
  ...extra,
});
const baseProps = { userId: 'me', partnerName: 'Léa', onRespond: jest.fn() };

describe('InvitationCard', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  it('lets the receiver propose something else with a message', () => {
    render(<InvitationCard request={request()} {...baseProps} />);
    fireEvent.press(screen.getByText('Autre chose'));
    expect(screen.getByLabelText('Ta proposition')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Ta proposition'), '  Plutôt demain ?  ');
    fireEvent.press(screen.getByText('Envoyer'));
    expect(baseProps.onRespond).toHaveBeenCalledWith({
      status: 'alternative',
      alternativeMessage: 'Plutôt demain ?',
    });
  });

  it('does not send an empty proposal', () => {
    render(<InvitationCard request={request()} {...baseProps} />);
    fireEvent.press(screen.getByText('Autre chose'));
    fireEvent.press(screen.getByText('Envoyer'));
    expect(baseProps.onRespond).not.toHaveBeenCalled();
  });

  it('turns a pending invitation into an expired one at its expiry time, with no refetch', () => {
    render(
      <InvitationCard
        request={request({ expiresAt: new Date(Date.now() + 2000).toISOString() })}
        {...baseProps}
      />,
    );
    expect(screen.getByText('Accepter')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(2600);
    });
    expect(screen.queryByText('Accepter')).toBeNull();
    expect(screen.getByText('Cette invitation a expiré')).toBeTruthy();
  });

  it('shows the sender the state of their invitation, with no answer buttons', () => {
    render(
      <InvitationCard
        request={request({ senderId: 'me', receiverId: 'partner', status: 'declined' })}
        {...baseProps}
      />,
    );
    expect(screen.getByText('Léa ne peut pas ce soir')).toBeTruthy();
    expect(screen.queryByText('Accepter')).toBeNull();
  });

  it('shows the alternative the other person suggested', () => {
    render(
      <InvitationCard
        request={request({
          senderId: 'me',
          receiverId: 'partner',
          status: 'alternative',
          alternativeMessage: 'Plutôt demain ?',
        })}
        {...baseProps}
      />,
    );
    expect(screen.getByText(/Léa propose : « Plutôt demain \? »/)).toBeTruthy();
  });

  it('never promises a meeting', () => {
    render(<InvitationCard request={request({ status: 'accepted' })} {...baseProps} />);
    expect(screen.getByText('Aucun rendez-vous n’est garanti.')).toBeTruthy();
  });
});
