import { type ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { colors } from '../../theme';
import { useEntrance } from './useEntrance';

/** `backdropFilter` is a web-only style; native keeps the darker translucent overlay. */
const blurStyle = (
  Platform.OS === 'web' ? { backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } : {}
) as object;

/**
 * A card centred in the viewport over a darkened, blurred backdrop. It fades and scales in, is at
 * most 86% of the height (the content scrolls inside), and closes on a tap outside, the back
 * gesture or the close control the caller renders.
 */
export function CenteredModal({
  visible,
  onClose,
  accessibilityLabel,
  children,
  tone = 'pink',
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  accessibilityLabel: string;
  children: ReactNode;
  tone?: 'pink' | 'gold';
  testID?: string;
}) {
  const { backdropStyle, panelStyle } = useEntrance(visible, 'card');

  return (
    <Modal visible={visible} transparent animationType='none' onRequestClose={onClose}>
      <View style={styles.root} testID={testID}>
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
          <Pressable
            style={[StyleSheet.absoluteFill, styles.backdrop, blurStyle]}
            onPress={onClose}
            accessibilityRole='button'
            accessibilityLabel='Fermer'
          />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={accessibilityLabel}
          style={[styles.card, tone === 'gold' ? styles.cardGold : styles.cardPink, panelStyle]}
        >
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.62)' },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    borderRadius: 24,
    borderWidth: 1,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
    elevation: 24,
  },
  cardPink: { borderColor: 'rgba(248,23,149,0.55)' },
  cardGold: { borderColor: 'rgba(254,209,118,0.55)' },
});
