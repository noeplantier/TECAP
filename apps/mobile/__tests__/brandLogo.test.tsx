import { render, screen } from '@testing-library/react-native';
import { BrandLogo } from '../src/components/BrandLogo';

describe('BrandLogo slot', () => {
  it('renders the wordmark while no official logo is configured', () => {
    render(<BrandLogo size='medium' showTagline />);
    expect(screen.getByLabelText('TÉCAP, T’es où ? On se capte ?')).toBeTruthy();
    expect(screen.queryByTestId('brand-logo-image')).toBeNull();
    expect(screen.getByText('T’es où ? On se capte ?')).toBeTruthy();
  });

  it('renders the image instead of the wordmark once a logo source is provided', () => {
    render(<BrandLogo logoSource={{ uri: 'https://example.test/logo.png' }} />);
    expect(screen.getByTestId('brand-logo-image')).toBeTruthy();
    expect(screen.queryByText(/TÉ/)).toBeNull();
  });
});
