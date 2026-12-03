import { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { BrandLogo } from '../components/BrandLogo';
import { EmptyState, ErrorState, LoadingSkeleton, Pill } from '../components/ui';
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
        <LoadingSkeleton rows={5} label='Chargement des conversations…' />
      ) : isBackendEnabled && conversations.isError && !hasRows ? (
        <ErrorState
          error={conversations.error}
          title='Conversations indisponibles'
          onRetry={() => void conversations.refetch()}
        />
      ) : !hasRows ? (
        <EmptyState
          icon='⌁'
          title='Pas encore de conversation'
          body='Les conversations apparaissent après un like réciproque. La soirée commence par une rencontre.'
          action={{ label: 'Découvrir des profils', onPress: () => goToDiscover(navigation) }}
        />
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
              const tabUnread = unreadTotal(tabs[key]);
              return (
                <Pill
                  key={key}
                  role='tab'
                  label={`${TAB_LABELS[key]} · ${tabs[key].length}${tabUnread > 0 ? ' ●' : ''}`}
                  selected={tab === key}
                  onPress={() => setChosenTab(key)}
                  testID={`inbox-tab-${key}`}
                />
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
              style={({ pressed }) => [
                styles.row,
                row.unread > 0 && styles.rowUnread,
                pressed && styles.rowPressed,
              ]}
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
  tabs: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  tabHint: { color: colors.muted, fontSize: 12, lineHeight: 17, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    minHeight: 80,
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  rowUnread: { borderColor: colors.pink, backgroundColor: colors.pinkWash },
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
    backgroundColor: colors.pinkAction,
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
});
