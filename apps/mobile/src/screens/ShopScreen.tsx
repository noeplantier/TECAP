import { goToDiscover } from '../navigation/routes';
import { useMemo, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ErrorState } from '../components/StateViews';
import { useEntitlements } from '../hooks';
import { demoCommerce } from '../lib/commerce';
import { boostFeatures, demoPhotos, inviteFeatures, premiumFeatures } from '../lib/demo';
import { isBackendEnabled } from '../lib/runtime';
import { useAppStore } from '../state/useAppStore';
import type { OfferId } from '../state/useAppStore';
import { colors, glow, gradients, radius, spacing } from '../theme';
import { BrandLogo } from '../components/BrandLogo';

type Mode = 'invite' | 'premium' | 'boost';
type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
const productCopy = {
  invite: {
    eyebrow: 'UNE INVITATION SPÉCIALE',
    title: 'ON SE CAPTE',
    titleAccent: 'CE SOIR ?',
    subtitle: 'Envoie une invitation spéciale au profil qui te plaît vraiment.',
    cta: 'Envoyer une invitation',
    hero: demoPhotos.night,
    accent: 'pink' as const,
  },
  premium: {
    eyebrow: 'PASSE EN PREMIUM',
    title: 'Plus de rencontres.',
    titleAccent: 'Plus de sorties.',
    subtitle:
      'Découvre qui sort, où et quand, et rencontre des personnes qui partagent tes soirées.',
    cta: 'Passer en Premium',
    hero: demoPhotos.night,
    accent: 'gold' as const,
  },
  boost: {
    eyebrow: 'BOOSTE TON PROFIL',
    title: 'Plus visible.',
    titleAccent: 'Plus d’opportunités.',
    subtitle: 'Sois plus visible pendant 1h et multiplie tes chances de rencontres.',
    cta: 'Activer mon Boost (1h)',
    hero: demoPhotos.night,
    accent: 'gold' as const,
  },
};

export function ShopScreen({ navigation }: { navigation: Navigation }) {
  const [mode, setMode] = useState<Mode>('premium');
  const [selected, setSelected] = useState<OfferId>('premium-12');
  const activatePremium = useAppStore((state) => state.activatePremium);
  const addBoosts = useAppStore((state) => state.addBoosts);
  const addInvitationCredits = useAppStore((state) => state.addInvitationCredits);
  const entitlements = useEntitlements();
  const copy = productCopy[mode];
  const features = useMemo(
    () =>
      mode === 'premium' ? premiumFeatures : mode === 'boost' ? boostFeatures : inviteFeatures,
    [mode],
  );
  const selectMode = (next: Mode) => {
    setMode(next);
    setSelected(next === 'premium' ? 'premium-12' : next === 'boost' ? 'boost-5' : 'invite-5');
  };
  const activateDemoOffer = async () => {
    const result = await demoCommerce.purchase(selected);
    if (mode === 'premium') activatePremium(result.offerId);
    if (mode === 'boost') addBoosts(selected === 'boost-5' ? 5 : 1, result.offerId);
    if (mode === 'invite') addInvitationCredits(selected === 'invite-5' ? 5 : 1, result.offerId);
    if (mode === 'invite') goToDiscover(navigation, 'Invitation');
    else
      Alert.alert(
        'C’est activé',
        'Mode démo : aucun paiement n’a été effectué et aucun achat fictif n’a été écrit dans Supabase.',
      );
  };
  const buy = async () => {
    if (isBackendEnabled) {
      Alert.alert(
        'Mode démo · aucun paiement',
        'Le paiement App Store / Google Play n’est pas configuré. Tu peux tester les avantages localement, sans débit ni écriture d’achat dans Supabase.',
        [
          { text: 'Pas maintenant', style: 'cancel' },
          { text: 'Activer la démo', onPress: () => void activateDemoOffer() },
        ],
      );
      return;
    }
    await activateDemoOffer();
  };
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <View>
          <BrandLogo size='medium' showTagline />
        </View>
        <Text style={styles.info}>ⓘ</Text>
      </View>
      <View style={styles.modeBar}>
        {(['invite', 'premium', 'boost'] as Mode[]).map((item) => (
          <Pressable
            key={item}
            onPress={() => selectMode(item)}
            style={[
              styles.mode,
              mode === item && (item === 'invite' ? styles.modeActive : styles.modeActiveGold),
            ]}
          >
            <Text
              style={[
                styles.modeText,
                mode === item &&
                  (item === 'invite' ? styles.modeTextActive : styles.modeTextActiveGold),
              ]}
            >
              {item === 'invite' ? '♡ Invitation' : item === 'premium' ? '♛ Premium' : '↯ Boost'}
            </Text>
          </Pressable>
        ))}
      </View>
      {isBackendEnabled && entitlements.isError && !entitlements.data && (
        <ErrorState
          error={entitlements.error}
          title='Abonnement indisponible'
          onRetry={() => void entitlements.refetch()}
        />
      )}
      {isBackendEnabled && entitlements.data && (
        <View style={styles.entitlementBar}>
          <Text style={styles.entitlementText}>
            {entitlements.data.premium ? '♛ Premium actif' : 'Compte gratuit'} ·{' '}
            {entitlements.data.invitationCredits} invitation(s) · {entitlements.data.activeBoosts}{' '}
            boost(s) actif(s)
          </Text>
        </View>
      )}
      <View style={[styles.hero, copy.accent === 'gold' ? styles.heroGold : styles.heroPink]}>
        <Image source={{ uri: copy.hero }} style={styles.heroImage} />
        <View style={styles.heroShade} />
        <View style={styles.heroCopy}>
          <Text style={styles.eyebrow}>{copy.eyebrow}</Text>
          <Text style={styles.title}>
            {copy.title}
            {`\n`}
            <Text style={[styles.titleAccent, copy.accent === 'gold' && styles.titleAccentGold]}>
              {copy.titleAccent}
            </Text>
          </Text>
          <Text style={styles.subtitle}>{copy.subtitle}</Text>
        </View>
      </View>
      {mode === 'premium' && <PremiumComparison />}
      <View style={styles.featureCard}>
        {features.map((feature) => (
          <View key={feature.title} style={styles.featureRow}>
            <View
              style={[styles.featureIcon, mode === 'invite' ? styles.pinkGlow : styles.goldGlow]}
            >
              <Text style={[styles.featureIconText, mode !== 'invite' && styles.featureIconGold]}>
                {feature.icon}
              </Text>
            </View>
            <View style={styles.featureCopy}>
              <Text style={styles.featureTitle}>{feature.title}</Text>
              <Text style={styles.featureBody}>{feature.body}</Text>
            </View>
          </View>
        ))}
      </View>
      <OfferSelector mode={mode} selected={selected} onSelect={setSelected} />
      <Pressable onPress={buy} style={styles.ctaShell}>
        <LinearGradient
          colors={mode === 'invite' ? gradients.primaryCta : gradients.premiumCta}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.cta, mode === 'invite' ? glow.pink : glow.gold]}
        >
          <Text style={styles.ctaText}>
            {copy.cta} <Text style={styles.ctaArrow}>›</Text>
          </Text>
        </LinearGradient>
      </Pressable>
      {mode === 'invite' && (
        <Pressable onPress={() => goToDiscover(navigation, 'Invitation')} style={styles.secondary}>
          <Text style={styles.secondaryText}>Voir comment ça marche</Text>
        </Pressable>
      )}
      <Text style={styles.secure}>▣ Paiement sécurisé · Achat unique · Annulation possible</Text>
    </ScrollView>
  );
}

function PremiumComparison() {
  return (
    <View style={styles.comparison}>
      <View style={styles.comparisonHead}>
        <Text style={styles.comparisonTitle}>TÉCAP Premium</Text>
        <Text style={styles.comparisonBadge}>LE PLUS POPULAIRE</Text>
      </View>
      <Text style={styles.comparisonSubtitle}>L’expérience complète pour tes soirées.</Text>
      <View style={styles.comparisonColumns}>
        <View style={styles.comparisonColumn}>
          <Text style={styles.comparisonColumnTitle}>Gratuit</Text>
          <Text style={styles.comparisonValue}>25</Text>
          <Text style={styles.comparisonUnit}>LIKES / 24 H</Text>
          <Text style={styles.comparisonMuted}>Swipe et match</Text>
          <Text style={styles.comparisonMuted}>Événements publics</Text>
        </View>
        <View style={[styles.comparisonColumn, styles.comparisonPremium]}>
          <Text style={styles.comparisonColumnTitle}>♛ Premium</Text>
          <Text style={styles.comparisonValue}>∞</Text>
          <Text style={styles.comparisonUnit}>LIKES ILLIMITÉS</Text>
          <Text style={styles.comparisonFeature}>Voir qui sort ce soir</Text>
          <Text style={styles.comparisonFeature}>Filtres avancés</Text>
          <Text style={styles.comparisonFeature}>Boosts inclus</Text>
        </View>
      </View>
    </View>
  );
}

function OfferSelector({
  mode,
  selected,
  onSelect,
}: {
  mode: Mode;
  selected: OfferId;
  onSelect: (offer: OfferId) => void;
}) {
  const offers =
    mode === 'premium'
      ? [
          { id: 'premium-1' as OfferId, name: '1 mois', price: '19,99 €', detail: '/ mois' },
          {
            id: 'premium-12' as OfferId,
            name: '12 mois',
            price: '129,99 €',
            detail: 'soit 10,83 €/mois',
            badge: '-46%',
          },
        ]
      : mode === 'boost'
        ? [
            {
              id: 'boost-1' as OfferId,
              name: '1 Boost (1h)',
              price: '3,99 €',
              detail: 'activation immédiate',
            },
            {
              id: 'boost-5' as OfferId,
              name: '5 Boosts (1h)',
              price: '14,99 €',
              detail: 'soit 2,99 €/boost',
              badge: '-25%',
            },
          ]
        : [
            {
              id: 'invite-1' as OfferId,
              name: '1 demande',
              price: '5,99 €',
              detail: 'achat unique',
            },
            {
              id: 'invite-5' as OfferId,
              name: '5 demandes',
              price: '24,99 €',
              detail: 'achat unique',
              badge: '-17%',
            },
          ];
  return (
    <View style={styles.offerGrid}>
      {offers.map((offer) => (
        <Pressable
          key={offer.id}
          onPress={() => onSelect(offer.id)}
          style={[
            styles.offer,
            selected === offer.id &&
              (mode === 'invite' ? styles.offerSelected : styles.offerSelectedGold),
          ]}
        >
          {offer.badge && (
            <Text style={[styles.badge, mode !== 'invite' && styles.badgeGold]}>{offer.badge}</Text>
          )}
          <View
            style={[styles.radio, selected === offer.id && mode !== 'invite' && styles.radioGold]}
          >
            {selected === offer.id && (
              <View style={[styles.radioOn, mode !== 'invite' && styles.radioOnGold]} />
            )}
          </View>
          <Text style={styles.offerName}>{offer.name}</Text>
          <Text style={styles.offerPrice}>{offer.price}</Text>
          <Text style={styles.offerDetail}>{offer.detail}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingTop: 28,
    paddingBottom: 30,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  info: { color: colors.text, fontSize: 23 },
  modeBar: { flexDirection: 'row', gap: 7, marginVertical: 18 },
  entitlementBar: {
    backgroundColor: colors.goldWash,
    borderColor: colors.goldSoft,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  entitlementText: { color: colors.gold, fontSize: 9, fontWeight: '800', textAlign: 'center' },
  mode: {
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  modeActive: {
    borderColor: colors.hotPink,
    backgroundColor: colors.pinkWash,
    shadowColor: colors.pinkElectric,
    shadowOpacity: 0.65,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 9,
  },
  modeActiveGold: {
    borderColor: colors.goldHot,
    backgroundColor: colors.goldWash,
    shadowColor: colors.goldHot,
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 9,
  },
  modeText: { color: colors.muted, fontSize: 10 },
  modeTextActive: { color: colors.text, fontWeight: '800' },
  modeTextActiveGold: { color: colors.goldWhite, fontWeight: '900' },
  hero: {
    height: 245,
    borderRadius: radius.lg,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: colors.surface,
  },
  heroPink: { borderColor: colors.hotPink, borderWidth: 1, ...glow.pink },
  heroGold: { borderColor: colors.goldHot, borderWidth: 1, ...glow.gold },
  heroImage: { width: '100%', height: '100%' },
  heroShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(5,5,5,0.48)' },
  heroCopy: { position: 'absolute', left: 18, right: 18, bottom: 18 },
  eyebrow: {
    color: colors.gold,
    fontSize: 10,
    letterSpacing: 1.1,
    fontWeight: '900',
    marginBottom: 10,
  },
  title: { color: colors.text, fontSize: 29, lineHeight: 32, fontWeight: '900' },
  titleAccent: { color: colors.pinkLight, textShadowColor: colors.pinkGlow, textShadowRadius: 12 },
  titleAccentGold: {
    color: colors.goldLight,
    textShadowColor: colors.goldGlow,
    textShadowRadius: 12,
  },
  subtitle: { color: colors.text, fontSize: 12, lineHeight: 18, marginTop: 10 },
  comparison: {
    backgroundColor: colors.surface,
    borderColor: colors.goldSoft,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 15,
    marginTop: 10,
  },
  comparisonHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  comparisonTitle: { color: colors.gold, fontSize: 16, fontWeight: '900' },
  comparisonBadge: {
    color: colors.ivoryText,
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 8,
    fontWeight: '900',
  },
  comparisonSubtitle: { color: colors.mutedStrong, fontSize: 10, marginTop: 4 },
  comparisonColumns: { flexDirection: 'row', gap: 8, marginTop: 13 },
  comparisonColumn: {
    flex: 1,
    backgroundColor: colors.canvas,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 11,
  },
  comparisonPremium: {
    borderColor: colors.goldHot,
    backgroundColor: colors.goldWash,
    ...glow.gold,
  },
  comparisonColumnTitle: { color: colors.text, fontSize: 12, fontWeight: '800' },
  comparisonValue: { color: colors.pink, fontSize: 28, fontWeight: '900', marginTop: 7 },
  comparisonUnit: { color: colors.text, fontSize: 9, fontWeight: '900', marginTop: -3 },
  comparisonMuted: { color: colors.muted, fontSize: 9, marginTop: 10 },
  comparisonFeature: { color: colors.gold, fontSize: 9, marginTop: 10 },
  featureCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    marginTop: 10,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
  },
  featureIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    backgroundColor: colors.surfaceStrong,
  },
  pinkGlow: {
    shadowColor: colors.pinkElectric,
    shadowOpacity: 0.72,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  goldGlow: {
    shadowColor: colors.goldHot,
    shadowOpacity: 0.62,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  featureIconText: {
    color: colors.pinkLight,
    fontSize: 23,
    fontWeight: '900',
    textShadowColor: colors.pinkGlow,
    textShadowRadius: 10,
  },
  featureIconGold: { color: colors.goldLight, textShadowColor: colors.goldGlow },
  featureCopy: { flex: 1 },
  featureTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
  featureBody: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  offerGrid: { flexDirection: 'row', gap: 8, marginTop: 12 },
  offer: {
    flex: 1,
    minHeight: 112,
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    position: 'relative',
  },
  offerSelected: {
    borderColor: colors.hotPink,
    backgroundColor: colors.pinkWash,
    ...glow.pink,
  },
  offerSelectedGold: {
    borderColor: colors.goldHot,
    backgroundColor: colors.goldWash,
    ...glow.gold,
  },
  badge: {
    position: 'absolute',
    top: -10,
    left: 9,
    backgroundColor: colors.pink,
    color: colors.text,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 4,
    fontSize: 8,
    fontWeight: '800',
  },
  badgeGold: { backgroundColor: colors.goldHot, color: colors.ivoryText },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 10,
    borderColor: colors.muted,
    borderWidth: 1,
    alignSelf: 'flex-end',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioGold: { borderColor: colors.goldHot },
  radioOn: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pink },
  radioOnGold: { backgroundColor: colors.goldHot },
  offerName: { color: colors.mutedStrong, fontSize: 11, marginTop: 3 },
  offerPrice: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 4 },
  offerDetail: { color: colors.muted, fontSize: 9, marginTop: 4 },
  ctaShell: { borderRadius: radius.pill, overflow: 'hidden', marginTop: 17 },
  cta: { borderRadius: radius.pill, alignItems: 'center', padding: 16 },
  ctaText: { color: colors.ivoryText, fontSize: 15, fontWeight: '900' },
  ctaArrow: { fontSize: 23 },
  secondary: { alignItems: 'center', paddingVertical: 13 },
  secondaryText: { color: colors.mutedStrong, fontSize: 11 },
  secure: { color: colors.muted, textAlign: 'center', fontSize: 9, marginTop: 8 },
});
