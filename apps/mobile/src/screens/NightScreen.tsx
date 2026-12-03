import { goToDiscover } from '../navigation/routes';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { demoPhotos } from '../lib/demo';
import { isBackendEnabled } from '../lib/runtime';
import { useAppStore } from '../state/useAppStore';
import { colors, radius, spacing } from '../theme';
import { BrandLogo } from '../components/BrandLogo';
type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
export function NightScreen({ navigation }: { navigation: Navigation }) {
  const [joined, setJoined] = useState(false);
  const city = useAppStore((state) => state.city);
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={() => goToDiscover(navigation, 'Home')}
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.backButton}
        >
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <View style={styles.brandHeader}>
          <BrandLogo size='small' />
          <Text style={styles.context}>NIGHT</Text>
        </View>
        <View style={styles.backButton} />
      </View>
      <View style={styles.hero}>
        <Image source={{ uri: demoPhotos.night }} style={styles.image} />
        <View style={styles.shade} />
        <View style={styles.heroCopy}>
          <Text style={styles.eyebrow}>✦ {city.toLocaleUpperCase('fr-FR')} · 18+</Text>
          <Text style={styles.heroTitle}>On se capte IRL.</Text>
        </View>
      </View>
      <Text style={styles.date}>Date à confirmer</Text>
      <Text style={styles.meta}>Lieu à confirmer · {city}</Text>
      <Text style={styles.description}>
        Événement exemple · date, lieu et horaires à confirmer.
      </Text>
      {isBackendEnabled ? null : (
        <View style={styles.counter}>
          <Text style={styles.counterText}>128 personnes partantes · compteur d’exemple</Text>
        </View>
      )}
      <Text style={styles.section}>Ton bracelet, ton choix.</Text>
      <View style={styles.bracelets}>
        <Text style={styles.bracelet}>OPEN</Text>
        <Text style={styles.bracelet}>ON VERRA</Text>
        <Text style={styles.bracelet}>EN COUPLE</Text>
        <Text style={styles.bracelet}>PAS DE BRACELET</Text>
      </View>
      <Text style={styles.disclaimer}>
        Signal social volontaire, jamais un consentement. Tu peux changer d’avis et ne pas porter de
        bracelet.
      </Text>
      <Pressable
        onPress={() => {
          setJoined(true);
          navigation.navigate('Pass');
        }}
        style={styles.primary}
      >
        <Text style={styles.primaryText}>{joined ? 'Pass généré' : 'JE VIENS'}</Text>
      </Pressable>
      <Text style={styles.footer}>Respect, consentement et équipe d’accueil sur place.</Text>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  container: { flexGrow: 1, backgroundColor: colors.canvas, padding: spacing.lg, paddingTop: 28 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 17,
  },
  back: { color: colors.text, fontSize: 32 },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  brandHeader: { alignItems: 'center', gap: 2 },
  context: { color: colors.gold, fontSize: 11, letterSpacing: 1.2, fontWeight: '900' },
  hero: { height: 205, borderRadius: radius.lg, overflow: 'hidden', position: 'relative' },
  image: { width: '100%', height: '100%' },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(14,15,26,.42)' },
  heroCopy: { position: 'absolute', left: 15, bottom: 17 },
  eyebrow: { color: colors.mutedStrong, fontSize: 12 },
  heroTitle: { color: colors.text, fontSize: 23, fontWeight: '800', marginTop: 7 },
  date: { color: colors.text, fontWeight: '700', fontSize: 12, marginTop: 16 },
  meta: { color: colors.mutedStrong, fontSize: 12, marginTop: 7 },
  description: { color: colors.muted, fontSize: 12, marginTop: 8 },
  counter: { backgroundColor: colors.surface, borderRadius: radius.md, padding: 14, marginTop: 15 },
  counterText: { color: colors.mutedStrong, fontSize: 12 },
  section: { color: colors.text, fontSize: 15, fontWeight: '800', marginTop: 18 },
  bracelets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 11 },
  bracelet: {
    color: colors.text,
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 12,
  },
  disclaimer: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 12 },
  primary: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: colors.ivory,
    borderRadius: radius.pill,
    padding: 16,
    alignItems: 'center',
    marginTop: 14,
  },
  primaryText: { color: colors.ivoryText, fontWeight: '900' },
  footer: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 12 },
});
