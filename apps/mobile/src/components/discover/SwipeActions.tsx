import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, glow, spacing } from '../../theme';
import { NeonIcon, type NeonIconName } from '../NeonIcon';

/**
 * Pass, full profile, like: the three things to do with a card, always in reach under it. Like is
 * the main one (pink halo), pass is lit gold; each sinks when pressed.
 */
export function SwipeActions({
  onPass,
  onDetails,
  onLike,
  busy,
  likeLocked,
}: {
  onPass: () => void;
  onDetails: () => void;
  onLike: () => void;
  busy: boolean;
  /** The free likes are used up: liking explains itself instead of sending. */
  likeLocked: boolean;
}) {
  return (
    <View style={styles.row} testID='swipe-actions'>
      <Action
        caption='Passer'
        label='Passer'
        icon='close'
        size={60}
        disabled={busy}
        onPress={onPass}
        look={styles.pass}
        iconColor={colors.gold}
      />
      <Action
        caption='Fiche'
        label='Voir la fiche complète'
        icon='person-outline'
        size={48}
        onPress={onDetails}
        look={styles.details}
        iconColor={colors.mutedStrong}
      />
      <Action
        caption='J’aime'
        label={likeLocked ? 'J’aime, indisponible : likes gratuits utilisés' : 'J’aime'}
        icon='heart'
        size={76}
        disabled={busy}
        dimmed={likeLocked}
        onPress={onLike}
        look={styles.like}
        iconColor={colors.onAccent}
        testID='discover-like'
      />
    </View>
  );
}

function Action({
  caption,
  label,
  icon,
  size,
  onPress,
  look,
  iconColor,
  disabled = false,
  dimmed = false,
  testID,
}: {
  caption: string;
  label: string;
  icon: NeonIconName;
  size: number;
  onPress: () => void;
  look: object;
  iconColor: string;
  disabled?: boolean;
  dimmed?: boolean;
  testID?: string;
}) {
  return (
    <View style={styles.item}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole='button'
        accessibilityLabel={label}
        accessibilityState={{ disabled: disabled || dimmed }}
        testID={testID}
        style={({ pressed }) => [
          styles.round,
          { width: size, height: size, borderRadius: size / 2 },
          look,
          dimmed && styles.dimmed,
          pressed && styles.pressed,
        ]}
      >
        <NeonIcon name={icon} size={Math.round(size * 0.44)} tone='none' color={iconColor} />
      </Pressable>
      <Text style={styles.caption} accessibilityElementsHidden importantForAccessibility='no'>
        {caption}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: spacing.xl,
  },
  item: { alignItems: 'center', gap: 4 },
  round: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  pass: { backgroundColor: colors.goldWash, borderColor: colors.gold, ...glow.goldActive },
  details: { backgroundColor: colors.surface, borderColor: colors.lineBright },
  like: { backgroundColor: colors.pinkAction, borderColor: colors.pink, ...glow.pinkActive },
  dimmed: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.9 }] },
  caption: { color: colors.mutedStrong, fontSize: 12, fontWeight: '700' },
});
