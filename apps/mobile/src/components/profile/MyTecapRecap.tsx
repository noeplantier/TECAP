import { StyleSheet, Text, View } from 'react-native';
import { useMapPois, useVisitedPlaces } from '../../hooks';
import { isBackendEnabled } from '../../lib/runtime';
import { suggestForTonight } from '../../lib/suggestions';
import { colors } from '../../theme';
import { Tappable } from '../ui/Tappable';

/**
 * The person's private TÉCAP summary. Only real data: visits come from scanned passes, ideas from
 * the favourite kind of evening they chose. What TÉCAP does not record says so.
 */
export function MyTecapRecap({
  city,
  favoriteOuting,
  favoritePlaces,
  onOpenPlace,
}: {
  city: string;
  favoriteOuting: string;
  favoritePlaces: string[];
  onOpenPlace?: (place: string) => void;
}) {
  const visits = useVisitedPlaces();
  const { pois } = useMapPois(city);
  const ideas = favoriteOuting
    ? suggestForTonight({
        plan: favoriteOuting,
        city,
        pois,
        events: [],
        partnerItems: [],
        limit: 3,
      })
    : [];

  return (
    <View style={styles.box} testID='my-tecap'>
      <Block title='Lieux préférés'>
        {favoritePlaces.length ? (
          favoritePlaces.map((place) => (
            <Line
              key={place}
              text={`⌖ ${place}`}
              onPress={onOpenPlace && (() => onOpenPlace(place))}
            />
          ))
        ) : (
          <Empty text='Ajoute tes lieux préférés en modifiant ton profil.' />
        )}
      </Block>

      <Block title='Lieux où tu es allé·e'>
        {!isBackendEnabled ? (
          <Empty text='Disponible avec un compte : seuls les pass scannés comptent.' />
        ) : visits.isError ? (
          <Empty text='Impossible de charger tes passages pour le moment.' />
        ) : visits.data?.length ? (
          visits.data.map((visit) => (
            <Line
              key={`${visit.eventName}-${visit.visitedAt}`}
              text={`${visit.venue} · ${visit.eventName} · ${new Date(visit.visitedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`}
              onPress={onOpenPlace && (() => onOpenPlace(visit.venue))}
            />
          ))
        ) : (
          <Empty text={visits.isLoading ? 'Chargement…' : 'Aucun pass scanné pour l’instant.'} />
        )}
      </Block>

      <Block title='Lieux qui pourraient te plaire'>
        {!favoriteOuting ? (
          <Empty text='Choisis ta sortie préférée pour obtenir des idées.' />
        ) : ideas.length ? (
          ideas.map((idea) => (
            <Line
              key={idea.key}
              text={`${idea.title} · ${idea.reason}`}
              onPress={onOpenPlace && (() => onOpenPlace(idea.venueName))}
            />
          ))
        ) : (
          <Empty text={`Aucun lieu « ${favoriteOuting} » à ${city} pour l’instant.`} />
        )}
      </Block>

      <Block title='Amis proches'>
        <Empty text='La liste d’amis n’existe pas encore dans TÉCAP.' />
      </Block>
      <Block title='Badges'>
        <Empty text='Aucun badge : TÉCAP n’en attribue pas encore.' />
      </Block>
      <Text style={styles.note}>Ce récapitulatif est privé : toi seul·e le vois.</Text>
    </View>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.block}>
      <Text style={styles.title}>{title}</Text>
      {children}
    </View>
  );
}
const Line = ({ text, onPress }: { text: string; onPress?: () => void }) =>
  onPress ? (
    <Tappable onPress={onPress} accessibilityLabel={`Voir ${text}`} style={styles.lineLink}>
      <Text style={styles.line}>{text}</Text>
      <Text style={styles.chevron}>›</Text>
    </Tappable>
  ) : (
    <Text style={styles.line}>{text}</Text>
  );
const Empty = ({ text }: { text: string }) => <Text style={styles.empty}>{text}</Text>;

const styles = StyleSheet.create({
  box: { gap: 14 },
  block: { gap: 4 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  lineLink: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chevron: { color: colors.gold, fontSize: 18 },
  line: { color: colors.mutedStrong, fontSize: 14, lineHeight: 20 },
  empty: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 17 },
});
