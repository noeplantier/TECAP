import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, touch, typography } from '../../theme';
import { BrandLogo } from '../BrandLogo';
import { HudLine } from './HudLine';

/** Top of a secondary screen: back, brand with its gold kicker, then the title. */
export function ScreenHeader({
  kicker,
  title,
  subtitle,
  onBack,
}: {
  kicker: string;
  title: string;
  subtitle?: string;
  onBack: () => void;
}) {
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Pressable
          onPress={onBack}
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.side}
        >
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <View style={styles.brand}>
          <BrandLogo size='small' />
          <Text style={styles.kicker}>{kicker}</Text>
        </View>
        <View style={styles.side} />
      </View>
      <HudLine wide />
      {title ? (
        <Text style={styles.title} accessibilityRole='header'>
          {title}
        </Text>
      ) : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  back: { color: colors.text, fontSize: 32 },
  brand: { alignItems: 'center', gap: 2 },
  kicker: { ...typography.eyebrow, color: colors.gold },
  title: { ...typography.screenTitle, color: colors.text },
  subtitle: { ...typography.body, color: colors.mutedStrong },
});
