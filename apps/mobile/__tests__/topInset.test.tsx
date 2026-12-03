import { render, screen } from '@testing-library/react-native';
import { TopInset } from '../src/components/DemoBanner';

const mockInsets = { top: 47, bottom: 34, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockInsets,
}));

describe('TopInset', () => {
  beforeEach(() => {
    mockInsets.top = 47;
  });

  it('reserves the notch height when the demo banner does not', () => {
    render(<TopInset visible />);
    expect(screen.getByTestId('top-inset').props.style).toMatchObject({ height: 47 });
  });

  it('adds nothing in demo mode or on a device without an inset', () => {
    render(<TopInset visible={false} />);
    expect(screen.queryByTestId('top-inset')).toBeNull();
    mockInsets.top = 0;
    render(<TopInset visible />);
    expect(screen.queryByTestId('top-inset')).toBeNull();
  });
});
