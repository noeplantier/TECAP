import { render, screen } from '@testing-library/react-native';
import { TopInset } from '../src/components/TopInset';

const mockInsets = { top: 47, bottom: 34, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockInsets,
}));

describe('TopInset', () => {
  beforeEach(() => {
    mockInsets.top = 47;
  });

  it('reserves the notch height', () => {
    render(<TopInset />);
    expect(screen.getByTestId('top-inset').props.style).toMatchObject({ height: 47 });
  });

  it('adds nothing on a device without an inset', () => {
    mockInsets.top = 0;
    render(<TopInset />);
    expect(screen.queryByTestId('top-inset')).toBeNull();
  });
});
