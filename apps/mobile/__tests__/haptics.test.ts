export {};

function load(os: 'ios' | 'web', impact: jest.Mock) {
  jest.resetModules();
  jest.doMock('react-native', () => ({ Platform: { OS: os } }));
  jest.doMock('expo-haptics', () => ({
    impactAsync: impact,
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
    NotificationFeedbackType: { Success: 'success' },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../src/lib/haptics') as typeof import('../src/lib/haptics');
}

describe('tapFeedback', () => {
  it('taps lightly or firmly on a device', () => {
    const impact = jest.fn().mockResolvedValue(undefined);
    const { tapFeedback } = load('ios', impact);
    tapFeedback();
    tapFeedback('medium');
    expect(impact.mock.calls).toEqual([['light'], ['medium']]);
  });

  it('does nothing on the web, and never throws when haptics fail', () => {
    const impact = jest.fn(() => {
      throw new Error('no motor');
    });
    expect(() => load('web', impact).tapFeedback()).not.toThrow();
    expect(impact).not.toHaveBeenCalled();
    expect(() => load('ios', impact).tapFeedback()).not.toThrow();
  });
});
