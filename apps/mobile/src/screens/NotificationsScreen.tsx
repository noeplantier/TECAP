import { useEffect, useMemo, useState } from 'react';
import { Tappable } from '../components/ui/Tappable';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorState, LoadingState } from '../components/StateViews';
import {
  useDeleteAllNotifications,
  useDeleteNotification,
  useMarkNotificationsRead,
  useNotificationPages,
  useNotificationsRealtime,
} from '../hooks';
import { isBackendEnabled } from '../lib/runtime';
import { presentLocalNotification } from '../lib/notifications';
import { groupByDay, notificationTime } from '../lib/notificationList';
import { describeError } from '../services';
import { useAppStore } from '../state/useAppStore';
import { colors, radius, spacing } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type NotificationItem = {
  id: string;
  type: 'match' | 'message' | 'catch' | 'system';
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
  data?: Record<string, string>;
};

export function NotificationsScreen({ navigation }: { navigation: Navigation }) {
  const localNotifications = useAppStore((state) => state.notifications);
  const markNotificationsRead = useAppStore((state) => state.markNotificationsRead);
  const removeLocal = useAppStore((state) => state.removeNotification);
  const clearLocal = useAppStore((state) => state.clearNotifications);
  const remoteNotifications = useNotificationPages();
  const markRemoteRead = useMarkNotificationsRead();
  const deleteOne = useDeleteNotification();
  const deleteAll = useDeleteAllNotifications();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const notifications: NotificationItem[] = useMemo(
    () =>
      isBackendEnabled
        ? (remoteNotifications.data?.pages.flatMap((page) => page.items) ?? []).map((item) => ({
            id: item.id,
            type: item.type as NotificationItem['type'],
            title: item.title,
            body: item.body,
            createdAt: new Date(item.created_at).getTime(),
            read: Boolean(item.read_at),
            data:
              typeof item.data === 'object' && item.data !== null
                ? (item.data as Record<string, string>)
                : undefined,
          }))
        : localNotifications.map((item) => ({
            id: item.id,
            type: item.type,
            title: item.title,
            body: item.body,
            createdAt: item.createdAt,
            read: item.read,
            data: item.data,
          })),
    [localNotifications, remoteNotifications.data],
  );

  useNotificationsRealtime((notification) => {
    if (!notification) return;
    void presentLocalNotification({
      type: notification.type as 'match' | 'message' | 'catch' | 'system',
      title: notification.title,
      body: notification.body,
      data:
        typeof notification.data === 'object' && notification.data !== null
          ? (notification.data as { matchId?: string; requestId?: string; route?: string })
          : undefined,
    });
  });

  const markRemoteReadMutate = markRemoteRead.mutate;
  useEffect(() => {
    if (isBackendEnabled) markRemoteReadMutate();
    else markNotificationsRead();
  }, [markNotificationsRead, markRemoteReadMutate]);

  const openNotification = (item: NotificationItem) => {
    if (item.data?.matchId) {
      navigation.navigate('MainTabs', {
        screen: 'MessagesTab',
        params: { screen: 'Conversation', params: { matchId: item.data.matchId } },
      });
      return;
    }
    if (item.data?.route === 'EveningStatus') {
      navigation.navigate('MainTabs', {
        screen: 'OutingsTab',
        params: { screen: 'EveningStatus' },
      });
      return;
    }
    navigation.goBack?.();
  };

  const remove = async (id: string) => {
    if (pendingId) return;
    setPendingId(id);
    setError(null);
    try {
      if (isBackendEnabled) await deleteOne.mutateAsync(id);
      else removeLocal(id);
    } catch (failure) {
      setError(`${describeError(failure).message} La notification n’a pas été supprimée.`);
    } finally {
      setPendingId(null);
    }
  };

  const removeAll = async () => {
    setError(null);
    try {
      if (isBackendEnabled) await deleteAll.mutateAsync();
      else clearLocal();
      setConfirmAll(false);
    } catch (failure) {
      setError(`${describeError(failure).message} Tes notifications n’ont pas été supprimées.`);
    }
  };

  const loading = isBackendEnabled && remoteNotifications.isLoading && notifications.length === 0;
  const failed = isBackendEnabled && remoteNotifications.isError && notifications.length === 0;
  const groups = groupByDay(notifications);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack?.()}
          accessibilityRole='button'
          accessibilityLabel='Retour'
          style={styles.iconButton}
        >
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <BrandLogo size='small' />
        <View style={styles.iconButton} />
      </View>
      <Text style={styles.title} accessibilityRole='header'>
        Notifications
      </Text>
      <Text style={styles.subtitle}>Tes matchs, messages et plans de soirée au même endroit.</Text>

      {notifications.length > 0 ? (
        confirmAll ? (
          <View style={styles.confirm} testID='delete-all-confirm'>
            <Text style={styles.confirmText}>
              Supprimer toutes tes notifications ? C’est définitif.
            </Text>
            <View style={styles.confirmActions}>
              <Pressable
                onPress={() => setConfirmAll(false)}
                disabled={deleteAll.isPending}
                accessibilityRole='button'
                style={styles.outline}
              >
                <Text style={styles.outlineText}>Annuler</Text>
              </Pressable>
              <Pressable
                onPress={() => void removeAll()}
                disabled={deleteAll.isPending}
                accessibilityRole='button'
                testID='delete-all-yes'
                style={[styles.outline, styles.danger, deleteAll.isPending && styles.off]}
              >
                <Text style={styles.dangerText}>
                  {deleteAll.isPending ? 'Suppression…' : 'Tout supprimer'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={() => setConfirmAll(true)}
            accessibilityRole='button'
            testID='delete-all'
            style={styles.deleteAll}
          >
            <Text style={styles.deleteAllText}>Tout supprimer</Text>
          </Pressable>
        )
      ) : null}

      {error ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {error}
        </Text>
      ) : null}

      {loading ? (
        <LoadingState label='Chargement des notifications…' />
      ) : failed ? (
        <ErrorState
          error={remoteNotifications.error}
          title='Notifications indisponibles'
          onRetry={() => void remoteNotifications.refetch()}
        />
      ) : notifications.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>✦</Text>
          <Text style={styles.emptyTitle}>Tout est calme pour l’instant</Text>
          <Text style={styles.emptyBody}>
            Les nouveautés apparaîtront ici, même si tu n’actives pas les notifications système.
          </Text>
        </View>
      ) : (
        groups.map((group) => (
          <View key={group.label} style={styles.group}>
            <Text style={styles.groupTitle}>{group.label}</Text>
            {group.items.map((item) => (
              <View
                key={item.id}
                style={[styles.card, !item.read && styles.cardUnread]}
                testID={`notification-${item.id}`}
              >
                <Tappable
                  onPress={() => openNotification(item)}
                  accessibilityRole='button'
                  accessibilityLabel={`${item.read ? '' : 'Non lue. '}${item.title}. ${item.body}`}
                  style={styles.open}
                >
                  <View style={styles.dot}>
                    <Text style={styles.dotText}>
                      {item.type === 'match'
                        ? '♡'
                        : item.type === 'message'
                          ? '⌁'
                          : item.type === 'catch'
                            ? '✦'
                            : '!'}
                    </Text>
                  </View>
                  <View style={styles.copy}>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Text style={styles.cardBody}>{item.body}</Text>
                    <Text style={styles.time}>{notificationTime(item.createdAt)}</Text>
                  </View>
                </Tappable>
                <Pressable
                  onPress={() => void remove(item.id)}
                  disabled={pendingId !== null}
                  accessibilityRole='button'
                  accessibilityLabel={`Supprimer la notification ${item.title}`}
                  testID={`delete-notification-${item.id}`}
                  style={styles.delete}
                >
                  <Text style={styles.deleteText}>{pendingId === item.id ? '…' : '×'}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ))
      )}

      {isBackendEnabled && remoteNotifications.hasNextPage ? (
        <Pressable
          onPress={() => void remoteNotifications.fetchNextPage()}
          disabled={remoteNotifications.isFetchingNextPage}
          accessibilityRole='button'
          testID='load-more'
          style={styles.more}
        >
          <Text style={styles.moreText}>
            {remoteNotifications.isFetchingNextPage ? 'Chargement…' : 'Voir plus anciennes'}
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingTop: 28,
    paddingBottom: 120,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { color: colors.text, fontSize: 32 },
  title: { color: colors.text, fontSize: 27, fontWeight: '700', marginTop: 16 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  deleteAll: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center' },
  deleteAllText: { color: colors.pinkLight, fontSize: 14, fontWeight: '600' },
  confirm: {
    gap: 10,
    marginTop: 12,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.surface,
  },
  confirmText: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  confirmActions: { flexDirection: 'row', gap: 10 },
  outline: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  danger: { borderColor: colors.danger },
  dangerText: { color: colors.danger, fontSize: 15, fontWeight: '600' },
  off: { opacity: 0.55 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20, marginTop: 10 },
  group: { marginTop: 12, gap: 9 },
  groupTitle: { color: colors.mutedStrong, fontSize: 13, fontWeight: '600' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingLeft: 13,
  },
  cardUnread: { borderColor: colors.pink, backgroundColor: colors.pinkWash },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 13 },
  dot: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.pinkWash,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  dotText: { color: colors.pink, fontSize: 22 },
  copy: { flex: 1 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  cardBody: { color: colors.mutedStrong, fontSize: 13, lineHeight: 19, marginTop: 3 },
  time: { color: colors.muted, fontSize: 12, marginTop: 4 },
  delete: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteText: { color: colors.mutedStrong, fontSize: 22 },
  more: { minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  moreText: { color: colors.pinkLight, fontSize: 15, fontWeight: '600' },
  empty: { alignItems: 'center', paddingTop: 100, paddingHorizontal: 18 },
  emptyIcon: { color: colors.gold, fontSize: 54 },
  emptyTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 15,
  },
  emptyBody: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
});
