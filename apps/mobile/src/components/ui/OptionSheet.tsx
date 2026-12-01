import { type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { colors } from '../../theme';
import { useEntrance } from './useEntrance';

const blurStyle = (
  Platform.OS === 'web' ? { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } : {}
) as object;

/**
 * The panel every dropdown opens: slides up from the bottom over a dimmed backdrop, scrolls when
 * the list is long, and closes on a tap outside, the back gesture or its close control.
 */
export function OptionSheet({
  visible,
  title,
  onClose,
  children,
  footer,
  testID,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  testID?: string;
}) {
  const { backdropStyle, panelStyle } = useEntrance(visible, 'sheet');

  return (
    <Modal visible={visible} transparent animationType='none' onRequestClose={onClose}>
      <View style={styles.root} testID={testID}>
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
          <Pressable
            style={[StyleSheet.absoluteFill, styles.backdrop, blurStyle]}
            onPress={onClose}
            accessibilityRole='button'
            accessibilityLabel='Fermer la liste'
          />
        </Animated.View>
        <Animated.View accessibilityViewIsModal style={[styles.sheet, panelStyle]}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole='header' numberOfLines={1}>
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole='button'
              accessibilityLabel='Fermer'
              style={styles.close}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps='handled'
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.list}
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.58)' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '72%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.lineBright,
    paddingBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 8,
    minHeight: 56,
  },
  title: { color: colors.text, fontSize: 17, fontWeight: '800', flex: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: colors.mutedStrong, fontSize: 28, lineHeight: 30 },
  list: { paddingHorizontal: 12, paddingBottom: 8, gap: 2 },
  footer: { paddingHorizontal: 16, paddingTop: 8 },
});
