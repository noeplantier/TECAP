import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radius as radii } from '../../theme';
import { type Tone, toneBorder, toneGlow } from './tones';

/**
 * The shop's lit frame: a fine border with a halo. Use it for what is selected or featured, not
 * around everything.
 */
export function GlowBorder({
  tone = 'pink',
  strength = 'soft',
  radius = radii.lg,
  style,
  children,
  testID,
}: {
  tone?: Exclude<Tone, 'neutral'>;
  strength?: 'soft' | 'active';
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={[
        styles.frame,
        { borderColor: toneBorder[tone], borderRadius: radius },
        toneGlow[tone][strength],
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ frame: { borderWidth: 1 } });
