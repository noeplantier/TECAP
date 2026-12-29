import { useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../components/chat/Composer';
import { InvitationCard, type InvitationAnswer } from '../components/chat/InvitationCard';
import { MessageBubble } from '../components/chat/MessageBubble';
import { SafetyMenu } from '../components/SafetyMenu';
import { EmptyState, Tappable } from '../components/ui';
import { ErrorState, LoadingState } from '../components/StateViews';
import {
  useAppActive,
  useCatchRequests,
  useCatchRequestsRealtime,
  useChatSender,
  useConversationMessages,
  useConversationRealtime,
  useMarkConversationRead,
  useMatchProfile,
  useRespondToCatchRequest,
} from '../hooks';
import { flattenMessages } from '../lib/chatCache';
import { buildTimeline, type TimelineItem } from '../lib/chatTimeline';
import { demoProfiles } from '../lib/demo';
import { isBackendEnabled } from '../lib/runtime';
import { goToOutings, goToProfile } from '../navigation/routes';
import { describeError, type CatchRequest } from '../services';
import { useSession } from '../state/SessionProvider';
import { useAppStore } from '../state/useAppStore';
import { useOutbox, type OutboxItem } from '../state/useOutbox';
import { demoReply, icebreakers } from '../lib/dialogue';
import { colors, radius, spacing } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type Route = { params?: { matchId?: string } };
type HeaderProfile = { id: string; name: string; age: number; photo: string; city: string };

const NO_OUTBOX: OutboxItem[] = [];

export function ChatScreen({ navigation, route }: { navigation: Navigation; route?: Route }) {
  return isBackendEnabled ? (
    <BackendChat navigation={navigation} matchId={route?.params?.matchId} />
  ) : (
    <DemoChat navigation={navigation} matchId={route?.params?.matchId} />
  );
}

// ---------------------------------------------------------------------------------------
// Backend: server messages in pages, optimistic outbox, real invitations, real read receipts.
// ---------------------------------------------------------------------------------------
function BackendChat({ navigation, matchId }: { navigation: Navigation; matchId?: string }) {
  const userId = useSession().userId;
  const focused = useIsFocused();
  const appActive = useAppActive();
  const profileQuery = useMatchProfile(matchId);
  const messagesQuery = useConversationMessages(matchId);
  const requestsQuery = useCatchRequests(matchId);
  const outbox = useOutbox((state) => (matchId ? state.byMatch[matchId] : undefined)) ?? NO_OUTBOX;
  const { send, retry, discard } = useChatSender(matchId);
  const respond = useRespondToCatchRequest(matchId);
  const markRead = useMarkConversationRead(matchId, userId);
  useConversationRealtime(matchId);
  useCatchRequestsRealtime(matchId);

  const serverMessages = useMemo(() => flattenMessages(messagesQuery.data), [messagesQuery.data]);
  const timeline = useMemo(
    () => buildTimeline({ serverMessages, outbox, requests: requestsQuery.data ?? [], userId }),
    [outbox, requestsQuery.data, serverMessages, userId],
  );

  // A "sent" copy is dropped once the loaded messages contain the server's version.
  useEffect(() => {
    if (!matchId) return;
    const ids = new Set(
      serverMessages.flatMap((m) => (m.clientMessageId ? [m.clientMessageId] : [])),
    );
    useOutbox.getState().prune(matchId, ids);
  }, [matchId, serverMessages]);

  // Reading is reported only while the conversation is on screen and the app is in the
  // foreground. The effect re-runs when the number of unread incoming messages changes.
  const unreadIncoming = serverMessages.filter((m) => m.senderId !== userId && !m.readAt).length;
  const markReadRef = useRef(markRead.mutate);
  markReadRef.current = markRead.mutate;
  useEffect(() => {
    if (unreadIncoming > 0 && focused && appActive) markReadRef.current();
  }, [appActive, focused, unreadIncoming]);

  const goBack = () =>
    navigation.goBack ? navigation.goBack() : navigation.navigate('MessagesHome');

  if (!matchId)
    return (
      <Shell onBack={goBack}>
        <ErrorState
          error={new Error('missing match')}
          title='Aucune conversation sélectionnée'
          onRetry={() => navigation.navigate('MessagesHome')}
        />
        <Pressable onPress={() => navigation.navigate('MessagesHome')} style={styles.link}>
          <Text style={styles.linkText}>Voir mes messages</Text>
        </Pressable>
      </Shell>
    );
  if (profileQuery.isLoading || (messagesQuery.isLoading && !messagesQuery.data))
    return (
      <Shell onBack={goBack}>
        <LoadingState label='Chargement de la conversation…' />
      </Shell>
    );
  if (profileQuery.isError || !profileQuery.data)
    return (
      <Shell onBack={goBack}>
        <ErrorState
          error={profileQuery.error}
          title='Conversation indisponible'
          onRetry={() => void profileQuery.refetch()}
        />
      </Shell>
    );
  if (messagesQuery.isError && !messagesQuery.data)
    return (
      <Shell onBack={goBack}>
        <ErrorState
          error={messagesQuery.error}
          title='Messages indisponibles'
          onRetry={() => void messagesQuery.refetch()}
        />
      </Shell>
    );

  const respondingId = respond.isPending ? respond.variables?.requestId : undefined;
  const respondError =
    respond.isError && respond.variables
      ? { id: respond.variables.requestId, message: describeError(respond.error).message }
      : null;
  const partner = profileQuery.data;

  return (
    <ChatView
      profile={{
        id: partner.id,
        name: partner.name,
        age: partner.age,
        photo: partner.photo,
        city: partner.city,
      }}
      subtitle={partner.venue ? `Plan partagé · ${partner.venue}` : partner.city}
      onOpenProfile={() => goToProfile(navigation, partner.id, matchId)}
      suggestions={icebreakers(partner)}
      timeline={timeline}
      userId={userId}
      onBack={goBack}
      onSend={send}
      onRetry={retry}
      onDiscard={discard}
      hasOlder={Boolean(messagesQuery.hasNextPage)}
      loadingOlder={messagesQuery.isFetchingNextPage}
      onLoadOlder={() => void messagesQuery.fetchNextPage()}
      onRespond={(request, answer) =>
        respond.mutate({
          requestId: request.id,
          status: answer.status,
          alternativeMessage: answer.alternativeMessage,
        })
      }
      respondingId={respondingId}
      respondError={respondError}
      refreshError={messagesQuery.isError ? describeError(messagesQuery.error).message : null}
      onRefresh={() => void messagesQuery.refetch()}
      onCatchCta={() =>
        navigation.navigate('Invitation', {
          matchId,
          profileId: partner.id,
          profileName: partner.name,
          profilePhoto: partner.photo,
          venue: partner.venue,
        })
      }
    />
  );
}

// ---------------------------------------------------------------------------------------
// Demo: local, fictional conversation with a simulated reply. Clearly labelled.
// ---------------------------------------------------------------------------------------
function DemoChat({ navigation, matchId }: { navigation: Navigation; matchId?: string }) {
  const matches = useAppStore((state) => state.matches);
  const messages = useAppStore((state) => state.messages);
  const requests = useAppStore((state) => state.catchRequests);
  const addMessage = useAppStore((state) => state.addMessage);
  const markMatchRead = useAppStore((state) => state.markMatchRead);
  const [writing, setWriting] = useState(false);
  const replyTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(replyTimer.current), []);
  const selected = matches.find((match) => match.id === matchId) ?? matches[0];
  const profile = demoProfiles.find((item) => item.id === selected?.profileId);

  useEffect(() => {
    if (selected) markMatchRead(selected.id);
  }, [markMatchRead, selected]);

  const timeline = useMemo(() => {
    if (!selected) return [];
    return buildTimeline({
      serverMessages: messages
        .filter((message) => message.matchId === selected.id)
        .map((message) => ({
          id: message.id,
          matchId: message.matchId,
          senderId: message.sender === 'me' ? 'demo-me' : 'demo-them',
          body: message.text,
          createdAt: new Date(message.createdAt).toISOString(),
          readAt: null,
          clientMessageId: null,
        })),
      outbox: [],
      requests: requests
        .filter((request) => request.matchId === selected.id)
        .map<CatchRequest>((request) => ({
          id: request.id,
          matchId: request.matchId,
          senderId: 'demo-me',
          receiverId: request.receiverProfileId,
          intent: request.intent,
          venue: request.venue,
          timeOption: request.timeOption,
          message: request.message,
          status: request.status,
          expiresAt: new Date(request.createdAt + 8 * 3_600_000).toISOString(),
          createdAt: new Date(request.createdAt).toISOString(),
        })),
      userId: 'demo-me',
    });
  }, [messages, requests, selected]);

  const goBack = () =>
    navigation.goBack ? navigation.goBack() : navigation.navigate('MessagesHome');

  if (!selected || !profile)
    return (
      <Shell onBack={goBack}>
        <EmptyState
          icon='♡'
          title='Tes matchs apparaîtront ici'
          body='Like un profil qui sort ce soir et démarre une conversation quand le like est réciproque.'
          action={{ label: 'Voir qui sort ce soir', onPress: () => goToOutings(navigation) }}
        />
      </Shell>
    );

  const sendDemo = (text: string) => {
    addMessage(selected.id, 'me', text);
    const turn = messages.filter((m) => m.matchId === selected.id && m.sender === 'me').length;
    setWriting(true);
    clearTimeout(replyTimer.current);
    replyTimer.current = setTimeout(() => {
      addMessage(selected.id, 'them', demoReply(profile, text, turn));
      setWriting(false);
    }, 900);
  };

  return (
    <ChatView
      profile={{
        id: profile.id,
        name: profile.name,
        age: profile.age,
        photo: profile.photo,
        city: profile.city,
      }}
      subtitle={writing ? 'Mode démo · écrit…' : 'Mode démo · conversation simulée'}
      onOpenProfile={() => goToProfile(navigation, profile.id, selected.id)}
      suggestions={icebreakers(profile)}
      timeline={timeline}
      userId='demo-me'
      onBack={goBack}
      onSend={(text) => {
        sendDemo(text);
        return null;
      }}
      onRetry={() => undefined}
      onDiscard={() => undefined}
      hasOlder={false}
      loadingOlder={false}
      onLoadOlder={() => undefined}
      onRespond={() => undefined}
      respondingId={undefined}
      respondError={null}
      refreshError={null}
      onRefresh={() => undefined}
      onCatchCta={() =>
        navigation.navigate('Invitation', {
          matchId: selected.id,
          profileId: profile.id,
          profileName: profile.name,
          profilePhoto: profile.photo,
          venue: profile.venue,
        })
      }
    />
  );
}

// ---------------------------------------------------------------------------------------
// Shared presentation
// ---------------------------------------------------------------------------------------
function Shell({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <BackButton onPress={onBack} />
      </View>
      <View style={styles.shellBody}>{children}</View>
    </View>
  );
}

function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole='button'
      accessibilityLabel='Retour'
      style={styles.iconButton}
    >
      <Text style={styles.back}>‹</Text>
    </Pressable>
  );
}

type ChatViewProps = {
  profile: HeaderProfile;
  subtitle: string;
  timeline: TimelineItem[];
  userId: string | undefined;
  onBack: () => void;
  onOpenProfile: () => void;
  onSend: (text: string) => string | null;
  onRetry: (clientMessageId: string) => void;
  onDiscard: (clientMessageId: string) => void;
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onRespond: (request: CatchRequest, answer: InvitationAnswer) => void;
  respondingId: string | undefined;
  respondError: { id: string; message: string } | null;
  refreshError: string | null;
  onRefresh: () => void;
  onCatchCta?: () => void;
  /** Opening lines, shown until the person has written something. */
  suggestions?: string[];
};

function ChatView(props: ChatViewProps) {
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const { profile } = props;
  const renderItem = ({ item }: { item: TimelineItem }) =>
    item.kind === 'message' ? (
      <MessageBubble item={item} onRetry={props.onRetry} onDiscard={props.onDiscard} />
    ) : (
      <InvitationCard
        request={item.request}
        userId={props.userId}
        partnerName={profile.name}
        onRespond={(answer) => props.onRespond(item.request, answer)}
        responding={props.respondingId === item.request.id}
        errorMessage={
          props.respondError?.id === item.request.id ? props.respondError.message : null
        }
      />
    );
  const pendingInvitation = props.timeline.some(
    (item) => item.kind === 'invitation' && item.request.status === 'pending',
  );

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      // The app reserves the notch above this screen: count it, or the keyboard hides the input.
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <BackButton onPress={props.onBack} />
          <Tappable
            onPress={props.onOpenProfile}
            accessibilityLabel={`Voir le profil de ${profile.name}`}
            style={styles.person}
          >
            {profile.photo ? (
              <Image source={{ uri: profile.photo }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>{profile.name.slice(0, 1).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.headerCopy}>
              <Text style={styles.title} numberOfLines={1}>
                {profile.name}, {profile.age}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {props.subtitle}
              </Text>
            </View>
          </Tappable>
          <Pressable
            onPress={() => setMenuOpen(true)}
            accessibilityRole='button'
            accessibilityLabel='Options de la conversation : signaler ou bloquer'
            style={styles.iconButton}
          >
            <Text style={styles.more}>•••</Text>
          </Pressable>
        </View>
        {props.onCatchCta ? (
          <Tappable
            onPress={props.onCatchCta}
            disabled={pendingInvitation}
            style={[styles.catchCard, pendingInvitation && styles.catchCardDisabled]}
            accessibilityRole='button'
            accessibilityState={{ disabled: pendingInvitation }}
          >
            <Text style={styles.catchIcon}>✦</Text>
            <View style={styles.catchCopy}>
              <Text style={styles.catchTitle}>On se capte ce soir ?</Text>
              <Text style={styles.catchBody}>
                {pendingInvitation
                  ? 'Invitation en attente de réponse'
                  : 'Proposer un plan avec intention'}
              </Text>
            </View>
            <Text style={styles.catchArrow}>›</Text>
          </Tappable>
        ) : null}
        {props.refreshError ? (
          <Pressable
            onPress={props.onRefresh}
            accessibilityRole='button'
            style={styles.banner}
            accessibilityLiveRegion='polite'
          >
            <Text style={styles.bannerText}>{props.refreshError} Touche pour réessayer.</Text>
          </Pressable>
        ) : null}
        <FlatList
          inverted
          testID='message-list'
          data={props.timeline}
          keyExtractor={(item) => item.key}
          renderItem={renderItem}
          keyboardShouldPersistTaps='handled'
          onEndReached={() => {
            if (props.hasOlder && !props.loadingOlder) props.onLoadOlder();
          }}
          onEndReachedThreshold={0.4}
          contentContainerStyle={styles.list}
          ListFooterComponent={
            <View>
              {props.loadingOlder ? (
                <ActivityIndicator color={colors.pink} style={styles.olderSpinner} />
              ) : null}
              {!props.hasOlder ? (
                <View style={styles.matchBanner}>
                  <Text style={styles.matchIcon}>♡</Text>
                  <View style={styles.matchCopy}>
                    <Text style={styles.matchTitle}>
                      {isBackendEnabled ? 'Vous avez matché' : 'Match · Démo'}
                    </Text>
                    <Text style={styles.matchBody}>
                      {props.timeline.length === 0
                        ? `Dis bonjour à ${profile.name} : un message simple suffit.`
                        : 'Début de votre conversation.'}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          }
        />
        <View style={{ paddingBottom: insets.bottom }}>
          <Composer
            onSend={(text) => props.onSend(text)}
            suggestions={
              props.hasOlder || props.timeline.some((item) => item.kind === 'message' && item.mine)
                ? undefined
                : props.suggestions
            }
          />
        </View>
      </View>
      <SafetyMenu
        visible={menuOpen}
        profileId={profile.id}
        profileName={profile.name}
        onClose={() => setMenuOpen(false)}
        onBlocked={props.onBack}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.canvas, paddingTop: spacing.sm },
  shellBody: { flex: 1, justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { color: colors.text, fontSize: 32, lineHeight: 36 },
  more: { color: colors.mutedStrong, fontSize: 20, letterSpacing: 1 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginHorizontal: 8,
    borderColor: colors.pink,
    borderWidth: 1,
  },
  avatarFallback: {
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: colors.text, fontSize: 18, fontWeight: '700' },
  person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerCopy: { flex: 1 },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  subtitle: { color: colors.mutedStrong, fontSize: 12, marginTop: 2 },
  catchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: spacing.md,
    marginBottom: 0,
    padding: 12,
    minHeight: 56,
    borderColor: colors.gold,
    borderWidth: 1,
    borderRadius: radius.lg,
    backgroundColor: colors.goldWash,
  },
  catchCardDisabled: { opacity: 0.6 },
  catchIcon: { color: colors.gold, fontSize: 22, marginRight: 10 },
  catchCopy: { flex: 1 },
  catchTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  catchBody: { color: colors.mutedStrong, fontSize: 12, marginTop: 3 },
  catchArrow: { color: colors.gold, fontSize: 24 },
  banner: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  bannerText: { color: colors.goldLight, fontSize: 13 },
  list: { paddingVertical: spacing.md },
  olderSpinner: { marginVertical: 12 },
  matchBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    margin: spacing.lg,
  },
  matchIcon: { color: colors.pink, fontSize: 24, marginRight: 10 },
  matchCopy: { flex: 1 },
  matchTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  matchBody: { color: colors.mutedStrong, fontSize: 13, marginTop: 3 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { color: colors.pinkLight, fontWeight: '700', fontSize: 15 },
});
