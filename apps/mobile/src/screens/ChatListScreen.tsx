import { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorState, LoadingState } from '../components/StateViews';
import { useConversations } from '../hooks';
import { demoProfiles } from '../lib/demo';
import {
  formatConversationTime,
  splitInbox,
  type InboxTab,
  previewFor,
  unreadTotal,
  type ConversationRow,
} from '../lib/conversationRows';
import { goToDiscover } from '../navigation/routes';
import { isBackendEnabled } from '../lib/runtime';
import { describeError } from '../services';
import { useSession } from '../state/SessionProvider';
import { useAppStore } from '../state/useAppStore';
import { colors, radius, spacing } from '../theme';

const VISIBLE_ROWS = 6;
const TAB_LABELS: Record<InboxTab, string> = { primary: 'Principal', general: 'Général' };

type Navigation = { navigate: (screen: string, params?: unknown) => void };

export function ChatListScreen({ navigation }: { navigation: Navigation }) {
  const matches = useAppStore((state) => state.matches);
  const messages = useAppStore((state) => state.messages);
  const requests = useAppStore((state) => state.catchRequests);
  const currentUserId = useSession().userId;
  const conversations = useConversations();
  const refetchConversations = conversations.refetch;

  useFocusEffect(
    useCallback(() => {
      if (isBackendEnabled) void refetchConversations();
    }, [refetchConversations]),
  );

  const rows: ConversationRow[] = useMemo(() => {
    if (isBackendEnabled)
      return (conversations.data ?? []).map((conversation) => ({
        id: conversation.id,
        name: `${conversation.profile.name}, ${conversation.profile.age}`,
        photo: conversation.profile.photo,
        city: conversation.profile.city,
        lastAt: conversation.lastMessage ? Date.parse(conversation.lastMessage.createdAt) : null,
        matchedAt: Date.parse(conversation.matchedAt),
        text: conversation.lastMessage?.text ?? null,
        sent: conversation.lastMessage ? conversation.lastMessage.senderId === currentUserId : null,
        unread: conversation.unreadCount,
      }));
    return matches.flatMap((match) => {
      const profile = demoProfiles.find((item) => item.id === match.profileId);
      if (!profile) return [];
      const thread = messages.filter((message) => message.matchId === match.id);
      const last = thread.reduce<(typeof thread)[number] | undefined>(
        (latest, message) => (!latest || message.createdAt > latest.createdAt ? message : latest),
        undefined,
      );
      const pending = requests.some(
        (request) => request.matchId === match.id && request.status === 'pending',
      );
      return [
        {
          id: match.id,
          name: `${profile.name}, ${profile.age}`,
          photo: profile.photo,
          city: `${profile.city} · ${profile.venue ?? 'disponible ce soir'}`,
          lastAt: last?.createdAt ?? null,
          matchedAt: match.createdAt,
          text: pending ? '✦ Demande On se capte ce soir ?' : (last?.text ?? null),
          sent: last ? last.sender === 'me' : null,
          unread: thread.filter((message) => message.sender === 'them' && !message.read).length,
        },
      ];
    });
  }, [conversations.data, currentUserId, matches, messages, requests]);

  const tabs = useMemo(() => splitInbox(rows), [rows]);
  const [chosenTab, setChosenTab] = useState<InboxTab | null>(null);
  const [expanded, setExpanded] = useState<Record<InboxTab, boolean>>({
    primary: false,
    general: false,
  });
  // Land on the first tab that has something, unless the person picked one that still has rows.
  const tab: InboxTab =
    chosenTab && tabs[chosenTab].length > 0
      ? chosenTab
      : tabs.primary.length > 0
        ? 'primary'
        : 'general';
  const tabRows = tabs[tab];
  const visibleRows = expanded[tab] ? tabRows : tabRows.slice(0, VISIBLE_ROWS);
  const hiddenCount = tabRows.length - visibleRows.length;
  const unread = unreadTotal(rows);
  const hasRows = rows.length > 0;

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        isBackendEnabled ? (
          <RefreshControl
            refreshing={conversations.isRefetching}
            onRefresh={() => void conversations.refetch()}
            tintColor={colors.pink}
          />
        ) : undefined
      }
    >
      <View style={styles.header}>
        <BrandLogo size='small' />
        <Text style={styles.title} accessibilityRole='header'>
          Messages
        </Text>
        <Text style={styles.count}>
          {rows.length} conversation{rows.length > 1 ? 's' : ''}
          {unread > 0 ? ` · ${unread} non lu${unread > 1 ? 's' : ''}` : ''}
        </Text>
      </View>
      {isBackendEnabled && conversations.isLoading && !hasRows ? (
        <LoadingState label='Chargement des conversations…' />
      ) : isBackendEnabled && conversations.isError && !hasRows ? (
        <ErrorState
          error={conversations.error}
          title='Conversations indisponibles'
          onRetry={() => void conversations.refetch()}
        />
      ) : !hasRows ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>⌁</Text>
          <Text style={styles.emptyTitle}>Pas encore de conversation</Text>
          <Text style={styles.emptyBody}>
            Les conversations apparaissent après un like réciproque. La soirée commence par une
            rencontre.
          </Text>
          <Pressable
            onPress={() => goToDiscover(navigation)}
            accessibilityRole='button'
            style={styles.primary}
          >
            <Text style={styles.primaryText}>Découvrir des profils</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {isBackendEnabled && conversations.isError ? (
            <Pressable
              onPress={() => void conversations.refetch()}
              accessibilityRole='button'
              style={styles.staleBanner}
            >
              <Text style={styles.staleText}>
                {describeError(conversations.error).message} Touche pour réessayer.
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.tabs} accessibilityRole='tablist'>
            {(['primary', 'general'] as const).map((key) => {
              const on = tab === key;
              const tabUnread = unreadTotal(tabs[key]);
              return (
                <Pressable
                  key={key}
                  onPress={() => setChosenTab(key)}
                  accessibilityRole='tab'
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${TAB_LABELS[key]}, ${tabs[key].length} conversation${tabs[key].length > 1 ? 's' : ''}`}
                  testID={`inbox-tab-${key}`}
                  style={[styles.tab, on && styles.tabOn]}
                >
                  <Text style={[styles.tabText, on && styles.tabTextOn]}>{TAB_LABELS[key]}</Text>
                  <Text style={[styles.tabCount, on && styles.tabCountOn]}>{tabs[key].length}</Text>
                  {tabUnread > 0 ? <View style={styles.tabDot} /> : null}
                </Pressable>
              );
            })}
          </View>
          {tab === 'general' ? (
            <Text style={styles.tabHint}>
              Conversations plus anciennes, sans message non lu. Un nouveau message les remet dans
              Principal.
            </Text>
          ) : null}
          {visibleRows.map((row) => (
            <Pressable
              key={row.id}
              onPress={() => navigation.navigate('Conversation', { matchId: row.id })}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              accessibilityRole='button'
              accessibilityLabel={`${row.name}. ${
                row.unread > 0
                  ? `${row.unread} message${row.unread > 1 ? 's' : ''} non lu${row.unread > 1 ? 's' : ''}. `
                  : ''
              }${previewFor(row)}`}
            >
              {row.photo ? (
                <Image source={{ uri: row.photo }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitial}>{row.name.slice(0, 1).toUpperCase()}</Text>
                </View>
              )}
              <View style={styles.copy}>
                <View style={styles.nameRow}>
                  <Text
                    style={[styles.name, row.unread > 0 && styles.nameUnread]}
                    numberOfLines={1}
                  >
                    {row.name}
                  </Text>
                  <Text style={[styles.time, row.unread > 0 && styles.timeUnread]}>
                    {formatConversationTime(row.lastAt ?? row.matchedAt)}
                  </Text>
                </View>
                <View style={styles.previewRow}>
                  <Text
                    numberOfLines={1}
                    style={[styles.preview, row.unread > 0 && styles.previewUnread]}
                  >
                    {previewFor(row)}
                  </Text>
                  {row.unread > 0 ? (
                    <View style={styles.unreadPill} testID={`unread-${row.id}`}>
                      <Text style={styles.unreadText}>{row.unread > 99 ? '99+' : row.unread}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          ))}
          {tabRows.length > VISIBLE_ROWS ? (
            <Pressable
              onPress={() => setExpanded((current) => ({ ...current, [tab]: !current[tab] }))}
              accessibilityRole='button'
              accessibilityState={{ expanded: expanded[tab] }}
              testID='inbox-toggle'
              style={styles.more}
            >
              <Text style={styles.moreText}>
                {expanded[tab] ? 'Voir moins' : `Voir plus (${hiddenCount})`}
              </Text>
            </Pressable>
          ) : null}
        </>
      )}
    </ScrollView>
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
  header: { gap: 4, marginBottom: 14 },
  count: { color: colors.mutedStrong, fontSize: 13, fontWeight: '600' },
  title: { color: colors.text, fontSize: 30, fontWeight: '900' },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    marginBottom: 6,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabOn: { borderBottomColor: colors.pink },
  tabText: { color: colors.muted, fontSize: 15, fontWeight: '700' },
  tabTextOn: { color: colors.text, fontWeight: '900' },
  tabCount: { color: colors.muted, fontSize: 13 },
  tabCountOn: { color: colors.mutedStrong },
  tabDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.pink },
  tabHint: { color: colors.muted, fontSize: 12, lineHeight: 17, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    minHeight: 76,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  rowPressed: { backgroundColor: colors.surface },
  avatar: { width: 58, height: 58, borderRadius: 29 },
  copy: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: colors.text, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  nameUnread: { fontWeight: '900' },
  time: { color: colors.muted, fontSize: 12, marginLeft: 8 },
  timeUnread: { color: colors.pinkLight, fontWeight: '700' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  preview: { color: colors.muted, fontSize: 14, flex: 1 },
  previewUnread: { color: colors.text, fontWeight: '700' },
  unreadPill: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { color: colors.text, fontSize: 12, fontWeight: '900' },
  more: { minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  moreText: { color: colors.pinkLight, fontSize: 15, fontWeight: '800' },
  avatarFallback: {
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: colors.text, fontSize: 22, fontWeight: '900' },
  staleBanner: { minHeight: 44, justifyContent: 'center', marginBottom: 6 },
  staleText: { color: colors.goldLight, fontSize: 13 },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 90,
    paddingHorizontal: 20,
  },
  emptyIcon: { color: colors.pink, fontSize: 62 },
  emptyTitle: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 15,
  },
  emptyBody: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
  },
  primary: {
    backgroundColor: colors.pink,
    borderRadius: radius.pill,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 22,
    marginTop: 19,
  },
  primaryText: { color: colors.text, fontWeight: '900', fontSize: 16 },
});
