import { fireEvent, render, screen } from '@testing-library/react-native';
import { Composer } from '../src/components/chat/Composer';
import { demoReply, icebreakers } from '../src/lib/dialogue';

const profile = {
  name: 'Léa',
  interests: ['Vinyles', 'Expos'],
  venue: 'Le Chai',
  status: 'Un verre',
};

describe('icebreakers', () => {
  it('start from the match’s own plan and interests', () => {
    expect(icebreakers(profile)).toEqual([
      'Tu seras à Le Chai ce soir ?',
      'Vinyles : tu me racontes ?',
      'Plutôt Expos ou nouvelle découverte ce week-end ?',
    ]);
    expect(icebreakers({ name: 'Sam' })).toEqual(['Salut Sam ! Ton plan idéal ce soir ?']);
  });

  it('fill the message without sending it', () => {
    const onSend = jest.fn();
    render(<Composer onSend={onSend} suggestions={['Salut ?']} />);
    fireEvent.press(screen.getByTestId('icebreaker-0'));
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByTestId('composer-input').props.value).toBe('Salut ?');
    expect(screen.queryByTestId('icebreaker-0')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Envoyer' }));
    expect(onSend).toHaveBeenCalledWith('Salut ?');
  });
});

describe('demo replies', () => {
  it('answer what was written', () => {
    expect(demoReply(profile, 'On se voit à quelle heure ?', 0)).toContain('21 h');
    expect(demoReply(profile, 'Tu aimes les vinyles ?', 0)).toContain('vinyles');
    expect(demoReply(profile, 'On va boire un verre ?', 0)).toContain('Le Chai');
    expect(demoReply(profile, 'Salut !', 0)).toContain('un verre');
  });

  it('vary when nothing in particular is said', () => {
    expect(demoReply(profile, 'ok', 0)).not.toBe(demoReply(profile, 'ok', 1));
  });
});
