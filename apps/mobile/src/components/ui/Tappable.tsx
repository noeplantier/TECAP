import {
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

/**
 * Every card and row that opens something: it sinks under the finger and lights up under a
 * mouse, so what can be touched is obvious.
 */
export function Tappable({
  style,
  children,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      {...props}
      style={(state) => [
        style,
        (state as { hovered?: boolean }).hovered && styles.hovered,
        state.pressed && styles.pressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hovered: { opacity: 0.92 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.97 }] },
});
