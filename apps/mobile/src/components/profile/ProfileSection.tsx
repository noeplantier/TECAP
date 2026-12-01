import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../theme';

/**
 * A titled block of the profile that opens and closes, so the page stays short. Its content is
 * mounted only while open.
 */
export function ProfileSection({
  title,
  summary,
  defaultOpen = false,
  children,
  testID,
}: {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: ReactNode;
  testID?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={styles.card} testID={testID}>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole='button'
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        style={styles.header}
      >
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          {summary && !open ? (
            <Text style={styles.summary} numberOfLines={1}>
              {summary}
            </Text>
          ) : null}
        </View>
        <Text style={[styles.chevron, open && styles.chevronOpen]}>⌄</Text>
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 16 },
  copy: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  summary: { color: colors.muted, fontSize: 13 },
  chevron: { color: colors.mutedStrong, fontSize: 22, marginTop: -6 },
  chevronOpen: { color: colors.pink, transform: [{ rotate: '180deg' }], marginTop: 6 },
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 8 },
});
