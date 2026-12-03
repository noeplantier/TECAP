import { Image, type ImageSourcePropType, StyleSheet, Text, View } from 'react-native';
import { BRAND, LOGO_HEIGHT } from '../lib/brand';
import { colors } from '../theme';

type BrandLogoProps = {
  size?: 'small' | 'medium' | 'large';
  showTagline?: boolean;
  /** Overrides the brand logo; omit to use the one configured in `lib/brand`. */
  logoSource?: ImageSourcePropType | null;
};

const sizeMap = {
  small: { logo: 16, tagline: 11, spacing: 0.8 },
  medium: { logo: 25, tagline: 11, spacing: 1.2 },
  large: { logo: 36, tagline: 12, spacing: 2.6 },
};

export function BrandLogo({ size = 'medium', showTagline = false, logoSource }: BrandLogoProps) {
  const scale = sizeMap[size];

  const label = `${BRAND.name}, ${BRAND.tagline}`;
  const official = logoSource === undefined ? BRAND.logoSource : logoSource;

  return (
    <View accessible accessibilityLabel={label} testID='brand-logo'>
      {official ? (
        <Image
          source={official}
          resizeMode='contain'
          accessible={false}
          style={{ height: LOGO_HEIGHT[size], aspectRatio: BRAND.logoAspectRatio }}
          testID='brand-logo-image'
        />
      ) : (
        <Text style={[styles.logo, { fontSize: scale.logo, letterSpacing: scale.spacing }]}>
          TÉ<Text style={styles.accent}>CAP</Text>
        </Text>
      )}
      {showTagline && (
        <Text style={[styles.tagline, { fontSize: scale.tagline }]}>{BRAND.tagline}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  logo: {
    color: colors.text,
    fontWeight: '900',
    textShadowColor: colors.pinkGlow,
    textShadowRadius: 11,
    textShadowOffset: { width: 0, height: 0 },
  },
  accent: {
    color: colors.goldLight,
    textShadowColor: colors.goldGlow,
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  tagline: {
    color: colors.mutedStrong,
    marginTop: 2,
    textAlign: 'center',
    textShadowColor: colors.pinkGlow,
    textShadowRadius: 7,
    textShadowOffset: { width: 0, height: 0 },
  },
});
