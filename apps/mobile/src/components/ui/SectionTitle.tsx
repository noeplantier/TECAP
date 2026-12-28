import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, touch, typography } from '../../theme';
import { HudLine } from './HudLine';

/** Section heading: optional gold eyebrow, title, and at most one action on the right. */
export function SectionTitle({
  title,
  eyebrow,
  action,
}: {
  title: string;
  eyebrow?: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.row}>
      <View style={styles.copy}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title} accessibilityRole='header'>
          {title}
        </Text>
        <HudLine />
      </View>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole='button'
          accessibilityLabel={action.label}
          style={styles.action}
        >
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  copy: { flex: 1, gap: 2 },
  eyebrow: { ...typography.eyebrow, color: colors.gold },
  title: { ...typography.title, color: colors.text },
  action: { minHeight: touch.min, justifyContent: 'center', paddingLeft: spacing.sm },
  actionText: { color: colors.pinkLight, fontSize: 14, fontWeight: '600' },
});
