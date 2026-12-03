import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';

/**
 * Keeps every screen below the status bar / notch, in all modes. Screens never add the top inset
 * themselves.
 */
export function TopInset() {
  const insets = useSafeAreaInsets();
  if (insets.top === 0) return null;
  return <View style={{ height: insets.top, backgroundColor: colors.canvas }} testID='top-inset' />;
}
