import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Tappable } from '../components/ui/Tappable';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  ScreenHeader,
  SecondaryButton,
} from '../components/ui';
import { useConversations } from '../hooks';
import { demoProfiles } from '../lib/demo';
import { isBackendEnabled } from '../lib/runtime';
import { goToHome, goToMessages, goToOutings } from '../navigation/routes';
import { useAppStore } from '../state/useAppStore';
import { colors, radius, spacing, typography } from '../theme';

type Navigation = { navigate: (screen: string, params?: unknown) => void; goBack?: () => void };
type Person = { matchId: string; name: string; photo: string };

/**
 * The likes that were returned: the people the person matched with. TÉCAP does not show who liked
 * before a match, so nothing here pretends to.
 */
export function LikesScreen({ navigation }: { navigation: Navigation }) {
  const matches = useAppStore((state) => state.matches);
  const conversations = useConversations();
  const people: Person[] = isBackendEnabled
    ? (conversations.data ?? []).map((item) => ({
        matchId: item.id,
        name: `${item.profile.name}, ${item.profile.age}`,
        photo: item.profile.photo,
      }))
    : matches.flatMap((match) => {
        const profile = demoProfiles.find((item) => item.id === match.profileId);
        return profile
          ? [{ matchId: match.id, name: `${profile.name}, ${profile.age}`, photo: profile.photo }]
          : [];
      });

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ScreenHeader
        kicker='MES LIKES'
        title='Tes likes réciproques'
        subtitle='Les personnes qui t’ont liké aussi. Avant un match, personne ne voit qui l’a liké.'
        onBack={() => (navigation.goBack ? navigation.goBack() : goToHome(navigation))}
      />
      {isBackendEnabled && conversations.isLoading ? (
        <LoadingSkeleton label='Chargement de tes likes réciproques' />
      ) : isBackendEnabled && conversations.isError && !people.length ? (
        <ErrorState
          error={conversations.error}
          title='Likes indisponibles'
          onRetry={() => void conversations.refetch()}
        />
      ) : people.length ? (
        <View style={styles.grid}>
          {people.map((person) => (
            <Tappable
              key={person.matchId}
              onPress={() => goToMessages(navigation, 'Conversation', { matchId: person.matchId })}
              accessibilityRole='button'
              accessibilityLabel={`Écrire à ${person.name}`}
              testID={`like-${person.matchId}`}
              style={styles.tile}
            >
              {person.photo ? (
                <Image source={{ uri: person.photo }} style={styles.photo} />
              ) : (
                <View style={[styles.photo, styles.noPhoto]} />
              )}
              <Text style={styles.name} numberOfLines={1}>
                {person.name}
              </Text>
            </Tappable>
          ))}
        </View>
      ) : (
        <EmptyState
          icon='♡'
          title='Pas encore de like réciproque'
          body='Like des profils depuis Sorties : dès que c’est réciproque, la personne apparaît ici.'
          action={{ label: 'Voir qui sort ce soir', onPress: () => goToOutings(navigation) }}
        />
      )}
      {people.length ? (
        <SecondaryButton label='Voir mes messages' onPress={() => goToMessages(navigation)} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    paddingBottom: 120,
    gap: spacing.md,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    width: '48%',
    flexGrow: 1,
    maxWidth: '49%',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  photo: { width: '100%', aspectRatio: 4 / 5 },
  noPhoto: { backgroundColor: colors.surfaceStrong },
  name: { ...typography.cardTitle, color: colors.text, padding: spacing.sm },
});
