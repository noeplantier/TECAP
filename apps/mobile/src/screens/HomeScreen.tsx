import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  useReducedMotion,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  cancelEveningReminder,
  getEveningReminderEnabled,
  scheduleEveningReminder,
} from '../lib/notifications';
import { useMapPois, useNotifications } from '../hooks';
import { demoPhotos } from '../lib/demo';
import { isBackendEnabled } from '../lib/runtime';
import { goToMessages, goToOutings, navigateToTab, TAB_ROUTES } from '../navigation/routes';
import { pilotZoneNames } from '../lib/zones';
import { colors, gradients, glow, radius, spacing } from '../theme';
import { BrandLogo } from '../components/BrandLogo';
import { HudLine, Tappable } from '../components/ui';
import { PartnerFeed } from '../components/PartnerFeed';
import { PeopleSection } from '../components/people/PeopleSection';
import { PartnerShowcase } from '../components/venue/PartnerShowcase';
import { MapCanvas, type MapMarker } from '../components/MapCanvas';
import { openPoi, PoiModal } from '../components/PoiModal';
import type { TecapPoi } from '../lib/mapData';
import { NeonIcon, type NeonIconName } from '../components/NeonIcon';
import { useAppStore } from '../state/useAppStore';
import { useActiveCitySlug } from '../hooks/useMapPois';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type FeatureTileModel = {
  title: string;
  icon: NeonIconName;
  onPress: () => void;
  gold?: boolean;
  texture?: 'map';
};

export function HomeScreen({ navigation }: { navigation: Navigation }) {
  const { width: viewportWidth } = useWindowDimensions();
  const [shortcutGridWidth, setShortcutGridWidth] = useState(0);
  const compactTiles = shortcutGridWidth > 0 ? shortcutGridWidth < 340 : viewportWidth < 360;
  const city = useAppStore((state) => state.city);
  const citySlug = useActiveCitySlug();
  const localUnreadNotifications = useAppStore(
    (state) => state.notifications.filter((notification) => !notification.read).length,
  );
  const remoteNotifications = useNotifications();
  const unreadNotifications = isBackendEnabled
    ? (remoteNotifications.data ?? []).filter((item) => item.read_at === null).length
    : localUnreadNotifications;
  const isFocused = useIsFocused();
  const { pois: mapPois, mapCenter } = useMapPois(city);
  const [selectedPoi, setSelectedPoi] = useState<TecapPoi | null>(null);
  const mapRegion = useMemo(
    () => ({ ...mapCenter, latitudeDelta: 0.12, longitudeDelta: 0.12 }),
    [mapCenter],
  );
  const mapPeople = mapPois.reduce((sum, poi) => sum + poi.participantCount, 0);
  const pulse = useSharedValue(1);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  // One short pulse when the screen opens, never a permanent animation; none with reduce-motion.
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion) {
      pulse.value = 1;
      return;
    }
    pulse.value = withSequence(
      withTiming(1.08, { duration: 350 }),
      withTiming(1, { duration: 350 }),
    );
    return () => cancelAnimation(pulse);
  }, [pulse, reduceMotion]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      void getEveningReminderEnabled()
        .then((enabled) => {
          if (mounted) setReminderEnabled(enabled);
        })
        .catch(() => {
          if (mounted) setReminderEnabled(false);
        });
      return () => {
        mounted = false;
      };
    }, []),
  );

  const toggleReminder = async () => {
    if (reminderBusy) return;
    setReminderBusy(true);
    setReminderFeedback(null);
    try {
      if (reminderEnabled) {
        const result = await cancelEveningReminder();
        if (result.status === 'disabled') {
          setReminderEnabled(false);
        } else {
          setReminderFeedback('Le rappel du soir ne peut pas être modifié sur cet appareil.');
        }
        return;
      }
      const result = await scheduleEveningReminder(useAppStore.getState().reminderHour);
      if (result.status === 'scheduled') {
        setReminderEnabled(true);
      } else if (result.status === 'denied') {
        setReminderEnabled(false);
        setReminderFeedback('Autorise les notifications dans les réglages de ton téléphone.');
      } else {
        setReminderEnabled(false);
        setReminderFeedback('Le rappel quotidien est disponible dans l’app iOS ou Android.');
      }
    } catch {
      setReminderEnabled(false);
      setReminderFeedback('Le rappel n’a pas pu être enregistré. Réessaie dans un instant.');
    } finally {
      setReminderBusy(false);
    }
  };

  const tiles: FeatureTileModel[] = [
    {
      title: 'Messages',
      icon: 'chatbubble-ellipses-outline',
      onPress: () => goToMessages(navigation),
    },
    {
      title: 'Sortie',
      icon: 'sparkles-outline',
      onPress: () => goToOutings(navigation),
    },
    {
      title: 'Carte',
      icon: 'map-outline',
      texture: 'map',
      onPress: () => goToOutings(navigation, 'Map'),
    },
    {
      title: 'Statut',
      icon: 'moon-outline',
      onPress: () => goToOutings(navigation, 'EveningStatus'),
    },
    {
      title: 'Sécurité',
      icon: 'shield-checkmark-outline',
      onPress: () => navigateToTab(navigation, TAB_ROUTES.profile, 'Safety'),
    },
    {
      title: 'Mes likes',
      icon: 'heart-circle-outline',
      gold: true,
      onPress: () => goToOutings(navigation, 'WhoLikedMe'),
    },
  ];

  const openNotifications = () =>
    navigation.navigate('MainTabs', {
      screen: 'ProfileTab',
      params: { screen: 'Notifications' },
    });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.hero}>
        <Image
          source={{ uri: demoPhotos.homeBanner }}
          style={styles.heroPhoto}
          resizeMode='cover'
          accessible={false}
        />
        <LinearGradient
          pointerEvents='none'
          colors={gradients.heroShade}
          locations={[0, 0.48, 1]}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={styles.heroShade}
        />
        <View style={styles.heroContent}>
          <View style={styles.top}>
            <BrandLogo size='medium' />
            <Pressable
              onPress={openNotifications}
              style={styles.notificationButton}
              accessibilityRole='button'
              accessibilityLabel={
                unreadNotifications > 0
                  ? `Notifications, ${unreadNotifications} non lues`
                  : 'Notifications'
              }
            >
              <NeonIcon name='notifications-outline' size={23} tone='none' color={colors.text} />
              {unreadNotifications > 0 && <View style={styles.notificationDot} />}
            </Pressable>
          </View>
          <Pressable
            onPress={() => goToOutings(navigation, 'Map')}
            style={styles.locationRow}
            accessibilityRole='button'
            accessibilityLabel={`Ville ${city}, ouvrir la carte`}
          >
            <NeonIcon name='location' size={20} tone='gold' />
            <Text style={styles.location} numberOfLines={1}>
              {city}
            </Text>
            <NeonIcon name='chevron-down' size={16} tone='none' color={colors.text} />
            <View style={styles.ageBadge}>
              <Text style={styles.ageText}>18+</Text>
            </View>
            {!isBackendEnabled && (
              <View style={styles.demoBadge}>
                <Text style={styles.demoBadgeText}>DÉMO</Text>
              </View>
            )}
          </Pressable>
          <View style={styles.slogan}>
            <Text style={styles.sloganFirst}>T’es où ?</Text>
            <LinearGradient
              colors={gradients.primaryCta}
              start={{ x: 0, y: 0.3 }}
              end={{ x: 1, y: 0.7 }}
              style={styles.sloganBand}
            >
              <Text style={styles.sloganSecond}>On se capte ?</Text>
            </LinearGradient>
            <View style={styles.sloganUnderline} />
          </View>
          <HudLine wide />
          <Text style={styles.tagline}>La rencontre commence quand la soirée commence.</Text>
        </View>
      </View>

      <Tappable
        style={styles.statusCta}
        onPress={() => goToOutings(navigation, 'EveningStatus')}
        accessibilityRole='button'
      >
        <LinearGradient
          pointerEvents='none'
          colors={gradients.primaryCta}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
        <View style={styles.calendarIcon}>
          <NeonIcon name='calendar-outline' size={22} tone='none' color={colors.text} />
        </View>
        <View style={styles.statusCopy}>
          <Text style={styles.statusTitle}>{'T’as quoi de prévu ce soir\u00a0?'}</Text>
          <Text style={styles.statusSub}>Partage ton plan, ton lieu, tes envies…</Text>
        </View>
        <Animated.View style={[styles.plusCircle, pulseStyle]}>
          <Text style={styles.plus}>＋</Text>
        </Animated.View>
      </Tappable>

      <PeopleSection navigation={navigation} />

      <PartnerShowcase navigation={navigation} />
      <PartnerFeed
        citySlug={citySlug}
        navigation={navigation}
        title='Offres et soirées partenaires'
        limit={3}
      />

      <View style={styles.mapCard} testID='home-map'>
        <View style={styles.mapHead}>
          <View style={styles.mapCopy}>
            <Text style={styles.sectionTitle}>La carte du soir</Text>
            <Text style={styles.memberCount}>
              {mapPois.length} lieu{mapPois.length > 1 ? 'x' : ''}
              {mapPeople > 0
                ? ` · ${mapPeople} plan${mapPeople > 1 ? 's' : ''} partagé${mapPeople > 1 ? 's' : ''}`
                : ''}
            </Text>
          </View>
          <Pressable
            onPress={() => goToOutings(navigation, 'Map')}
            accessibilityRole='button'
            accessibilityLabel='Agrandir la carte'
            style={styles.mapExpand}
          >
            <NeonIcon name='expand-outline' size={16} tone='pink' />
            <Text style={styles.link}>Agrandir</Text>
          </Pressable>
        </View>
        {isFocused ? (
          <MapCanvas
            height={210}
            initialRegion={mapRegion}
            markers={mapPois as MapMarker[]}
            onMarkerPress={setSelectedPoi}
          />
        ) : (
          <View style={styles.mapPlaceholder} />
        )}
        <Text style={styles.mapNote}>
          Lieux choisis et zones agrégées · jamais de position exacte.
        </Text>
      </View>
      <PoiModal
        poi={selectedPoi}
        onClose={() => setSelectedPoi(null)}
        onAction={(poi) => {
          setSelectedPoi(null);
          openPoi(navigation, poi);
        }}
      />

      <View
        style={styles.hubGrid}
        onLayout={(event) => setShortcutGridWidth(Math.round(event.nativeEvent.layout.width))}
      >
        {tiles.map((tile) => (
          <FeatureTile key={tile.title} {...tile} compact={compactTiles} />
        ))}
      </View>

      <Pressable
        onPress={() => void toggleReminder()}
        style={styles.reminder}
        accessibilityRole='switch'
        accessibilityState={{ checked: reminderEnabled, disabled: reminderBusy }}
        accessibilityLabel='Me rappeler chaque soir à 18 h'
        disabled={reminderBusy}
      >
        <NeonIcon name='notifications-outline' size={22} tone='gold' />
        <Text style={styles.reminderText}>Me rappeler chaque soir à 18 h</Text>
        <View style={[styles.switchTrack, reminderEnabled && styles.switchTrackOn]}>
          <View style={[styles.switchThumb, reminderEnabled && styles.switchThumbOn]} />
        </View>
      </Pressable>
      {reminderFeedback && <Text style={styles.reminderFeedback}>{reminderFeedback}</Text>}

      <Tappable
        style={styles.waitlistCard}
        onPress={() => navigation.navigate('ZoneWaitlist')}
        accessibilityRole='button'
      >
        <NeonIcon name='sparkles-outline' size={21} tone='gold' />
        <View style={styles.rowCopy}>
          <Text style={styles.rowName}>Ta ville n’est pas encore ouverte ?</Text>
          <Text style={styles.rowMeta}>Préinscriptions · {pilotZoneNames()}</Text>
        </View>
        <NeonIcon name='chevron-forward' size={19} tone='none' color={colors.mutedStrong} />
      </Tappable>
      <Text style={styles.disclaimer}>
        Localisation volontaire · aucune position en direct ni historique.
      </Text>
    </ScrollView>
  );
}

function FeatureTile({
  title,
  icon,
  onPress,
  gold = false,
  texture,
  compact = false,
}: FeatureTileModel & { compact?: boolean }) {
  return (
    <Tappable
      onPress={onPress}
      style={[styles.hubButton, compact && styles.hubButtonCompact, gold && styles.hubButtonGold]}
      accessibilityRole='button'
      accessibilityLabel={title}
    >
      <View pointerEvents='none' style={styles.tileBackdrop}>
        {texture === 'map' ? (
          <MapTileTexture />
        ) : (
          <>
            {/* Light instead of stock photos: a tile is a door, not a picture of someone. */}
            <LinearGradient
              colors={gradients.holoBase}
              start={{ x: gold ? 0 : 1, y: 0 }}
              end={{ x: gold ? 1 : 0, y: 1 }}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={[styles.tileRing, gold && styles.tileRingGold]} />
          </>
        )}
      </View>
      <View style={styles.tileContent}>
        <NeonIcon
          name={icon}
          size={25}
          tone={gold ? 'gold' : 'pink'}
          color={gold ? colors.gold : colors.text}
        />
        <View style={styles.tileBottom}>
          <Text style={[styles.hubLabel, gold && styles.hubLabelGold]} numberOfLines={1}>
            {title}
          </Text>
          <NeonIcon
            name='chevron-forward'
            size={18}
            tone='none'
            color={gold ? colors.gold : colors.text}
          />
        </View>
      </View>
    </Tappable>
  );
}

function MapTileTexture() {
  return (
    <View style={styles.mapTileTexture}>
      <View style={[styles.mapRoad, styles.mapRoadOne]} />
      <View style={[styles.mapRoad, styles.mapRoadTwo]} />
      <View style={[styles.mapRoad, styles.mapRoadThree]} />
      <View style={styles.mapTilePin}>
        <NeonIcon name='location' size={20} tone='pink' />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.md,
    paddingTop: 0,
    paddingBottom: 120,
    gap: 16,
  },
  mapCard: {
    gap: 10,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  mapHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  mapCopy: { flex: 1, minWidth: 0 },
  mapExpand: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 8 },
  mapNote: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  mapPlaceholder: { height: 210, borderRadius: radius.md, backgroundColor: colors.surfaceStrong },
  hero: {
    minHeight: 196,
    marginHorizontal: -spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: 14,
    paddingBottom: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  heroPhoto: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.82,
  },
  heroShade: { ...StyleSheet.absoluteFillObject },
  heroContent: { position: 'relative' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  notificationButton: {
    width: 44,
    height: 44,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.lineBright,
    backgroundColor: colors.scrimStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.pink,
  },
  locationRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    marginTop: 8,
    maxWidth: '100%',
  },
  location: { color: colors.text, fontSize: 15, fontWeight: '600', maxWidth: 190 },
  ageBadge: {
    borderWidth: 1,
    borderColor: colors.pink,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: colors.pinkWash,
  },
  ageText: { color: colors.pink, fontSize: 13, fontWeight: '700' },
  demoBadge: {
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderColor: colors.goldSoft,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  demoBadgeText: { color: colors.goldLight, fontSize: 12, fontWeight: '700', letterSpacing: 0.7 },
  slogan: { alignSelf: 'flex-start', marginTop: 8, maxWidth: '100%' },
  sloganFirst: {
    color: colors.text,
    fontSize: 27,
    lineHeight: 32,
    fontWeight: '900',
    fontStyle: 'italic',
  },
  sloganBand: {
    alignSelf: 'flex-start',
    borderRadius: 3,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  sloganSecond: {
    color: colors.text,
    fontSize: 27,
    lineHeight: 33,
    fontWeight: '900',
    fontStyle: 'italic',
  },
  sloganUnderline: {
    alignSelf: 'center',
    width: 134,
    height: 2,
    borderRadius: 2,
    backgroundColor: colors.pink,
    marginTop: 3,
    transform: [{ rotate: '-2deg' }],
  },
  tagline: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    marginTop: 9,
    maxWidth: 370,
  },
  statusCta: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.pink,
    paddingHorizontal: 12,
    paddingVertical: 10,
    overflow: 'hidden',
    shadowColor: colors.pink,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  calendarIcon: { width: 32, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  statusCopy: { flex: 1, minWidth: 0, paddingRight: 5 },
  statusTitle: { color: colors.text, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  statusSub: { color: colors.onAccent, fontSize: 12, lineHeight: 16, marginTop: 2 },
  plusCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: { color: colors.ivoryText, fontSize: 22, lineHeight: 25, fontWeight: '500' },
  reminder: {
    minHeight: 49,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.goldWash,
    borderColor: colors.goldSoft,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  reminderText: { color: colors.goldLight, flex: 1, fontSize: 13, fontWeight: '600' },
  switchTrack: {
    width: 49,
    height: 27,
    borderRadius: radius.pill,
    backgroundColor: colors.line,
    justifyContent: 'center',
    padding: 3,
  },
  switchTrackOn: { backgroundColor: colors.gold },
  switchThumb: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: colors.mutedStrong,
  },
  switchThumbOn: { alignSelf: 'flex-end', backgroundColor: colors.text },
  reminderFeedback: {
    color: colors.goldLight,
    fontSize: 12,
    lineHeight: 16,
    marginTop: -8,
    paddingHorizontal: 14,
  },
  hubGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hubButton: {
    width: '31.3%',
    minHeight: 62,
    aspectRatio: 1.75,
    borderRadius: radius.md,
    borderColor: colors.line,
    borderWidth: 1,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    position: 'relative',
  },
  hubButtonCompact: { width: '48%' },
  hubButtonGold: {
    borderColor: colors.goldSoft,
    backgroundColor: colors.goldWash,
    ...glow.gold,
  },
  tileBackdrop: { ...StyleSheet.absoluteFillObject },
  tileRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    top: -38,
    right: -30,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.pinkSoft,
  },
  tileRingGold: { borderColor: colors.goldSoft },
  tileContent: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  tileBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  hubLabel: { color: colors.text, flex: 1, fontSize: 13, fontWeight: '700' },
  hubLabelGold: { color: colors.goldLight },
  mapTileTexture: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.surfaceStrong,
    overflow: 'hidden',
  },
  mapRoad: { position: 'absolute', backgroundColor: colors.line, borderRadius: 4 },
  mapRoadOne: { width: '130%', height: 5, left: -8, top: '35%', transform: [{ rotate: '-18deg' }] },
  mapRoadTwo: { width: '140%', height: 3, left: -10, top: '68%', transform: [{ rotate: '15deg' }] },
  mapRoadThree: {
    width: 4,
    height: '130%',
    left: '58%',
    top: -12,
    transform: [{ rotate: '28deg' }],
  },
  mapTilePin: {
    position: 'absolute',
    top: '20%',
    right: '17%',
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.pinkWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { color: colors.text, fontSize: 21, fontWeight: '700' },
  link: { color: colors.pinkLight, fontSize: 13, fontWeight: '700' },
  memberCount: { color: colors.muted, fontSize: 12 },
  rowCopy: { flex: 1, minWidth: 0, marginHorizontal: 10 },
  rowName: { color: colors.text, fontWeight: '600', fontSize: 15 },
  rowMeta: { color: colors.mutedStrong, fontSize: 12, marginTop: 3 },
  waitlistCard: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.goldSoft,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 11,
  },
  disclaimer: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
});
