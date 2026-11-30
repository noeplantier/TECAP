import { useCallback, useMemo } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorState, LoadingState } from '../components/StateViews';
import { useConversations } from '../hooks';
import { demoProfiles } from '../lib/demo';
import {
  formatConversationTime,
  groupConversationRows,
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

  const groups = useMemo(() => groupConversationRows(rows), [rows]);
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
        <BrandLogo size='medium' showTagline />
        <Text style={styles.count}>
          {rows.length} conversation{rows.length > 1 ? 's' : ''}
          {unread > 0 ? ` · ${unread} non lu${unread > 1 ? 's' : ''}` : ''}
        </Text>
      </View>
      <Text style={styles.title}>Tes conversations</Text>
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
          {groups.map((group) => (
            <View key={group.category}>
              <Text style={styles.sectionTitle}>{group.category}</Text>
              {group.rows.map((row) => (
                <Pressable
                  key={row.id}
                  onPress={() => navigation.navigate('Conversation', { matchId: row.id })}
                  style={styles.row}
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
                      <Text style={styles.time}>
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
                          <Text style={styles.unreadText}>
                            {row.unread > 99 ? '99+' : row.unread}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.location} numberOfLines={1}>
                      ⌖ {row.city}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ))}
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { color: colors.mutedStrong, fontSize: 13, fontWeight: '700' },
  title: { color: colors.text, fontSize: 26, fontWeight: '900', marginTop: 28, marginBottom: 14 },
  sectionTitle: {
    color: colors.mutedStrong,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 8,
    marginBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    minHeight: 76,
    marginBottom: 9,
  },
  avatar: { width: 54, height: 54, borderRadius: 27, borderColor: colors.pink, borderWidth: 1 },
  copy: { flex: 1, marginLeft: 12 },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: colors.text, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  nameUnread: { fontWeight: '900' },
  time: { color: colors.muted, fontSize: 12, marginLeft: 8 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  preview: { color: colors.mutedStrong, fontSize: 14, flex: 1 },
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
  location: { color: colors.muted, fontSize: 12, marginTop: 4 },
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
