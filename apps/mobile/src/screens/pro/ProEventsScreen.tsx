import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  FormField,
  Notice,
  PrimaryButton,
  proStyles,
  SecondaryButton,
} from '../../components/pro/ProParts';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import { ToggleRow } from '../../components/ui';
import {
  useDeleteVenueEvent,
  useEventInterest,
  useSaveVenueEvent,
  useVenueEvents,
} from '../../hooks';
import {
  formatClockText,
  formatEventWhen,
  formatFrenchDate,
  parseEventDraft,
  VENUE_LIMITS,
  type EventDraft,
} from '../../lib/pro';
import { describeError, type VenueEvent } from '../../services';
import { ProGate, type ProNavigation } from './ProGate';

const EMPTY: EventDraft = {
  name: '',
  description: '',
  date: '',
  start: '21:00',
  end: '02:00',
  info: '',
  published: true,
};

function draftFrom(event: VenueEvent): EventDraft {
  const start = new Date(event.starts_at);
  const end = new Date(event.ends_at);
  return {
    name: event.name,
    description: event.description,
    date: formatFrenchDate(start),
    start: formatClockText(start),
    end: formatClockText(end),
    info: event.info,
    published: event.is_published,
  };
}

export function ProEventsScreen({ navigation }: { navigation: ProNavigation }) {
  return (
    <ProGate
      navigation={navigation}
      title='Événements et soirées'
      subtitle='Publie tes temps forts : ils apparaissent dans Découvrir et dans « T’as quoi de prévu ce soir ? ».'
    >
      {(venue) => <Events venueId={venue.id} />}
    </ProGate>
  );
}

function Events({ venueId }: { venueId: string }) {
  const events = useVenueEvents(venueId);
  const save = useSaveVenueEvent(venueId);
  const remove = useDeleteVenueEvent(venueId);
  const interest = useEventInterest(venueId);
  const totals = new Map((interest.data ?? []).map((row) => [row.eventId, row]));
  const [editing, setEditing] = useState<{ id?: string; draft: EventDraft } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const submit = async () => {
    if (!editing) return;
    const parsed = parseEventDraft(editing.draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    try {
      await save.mutateAsync({
        id: editing.id,
        name: parsed.name,
        description: parsed.description,
        info: parsed.info,
        startsAt: parsed.startsAt,
        endsAt: parsed.endsAt,
        published: editing.draft.published,
      });
      setEditing(null);
      setNotice({
        kind: 'success',
        text: editing.id ? 'Événement mis à jour.' : 'Événement créé.',
      });
    } catch (failure) {
      setError(`${describeError(failure).message} L’événement n’a pas été enregistré.`);
    }
  };

  const confirmRemove = async (id: string) => {
    try {
      await remove.mutateAsync(id);
      setConfirmId(null);
      setNotice({ kind: 'success', text: 'Événement supprimé.' });
    } catch (failure) {
      setNotice({
        kind: 'error',
        text: `${describeError(failure).message} L’événement n’a pas été supprimé.`,
      });
    }
  };

  const setField = (key: keyof EventDraft) => (value: string) => {
    setError(null);
    setEditing((current) =>
      current ? { ...current, draft: { ...current.draft, [key]: value } } : current,
    );
  };

  if (editing)
    return (
      <View style={proStyles.card} testID='event-form'>
        <Text style={proStyles.cardTitle}>
          {editing.id ? 'Modifier l’événement' : 'Nouvel événement'}
        </Text>
        <FormField
          label='Nom'
          value={editing.draft.name}
          onChangeText={setField('name')}
          maxLength={VENUE_LIMITS.eventName}
          disabled={save.isPending}
        />
        <FormField
          label='Description'
          value={editing.draft.description}
          onChangeText={setField('description')}
          multiline
          maxLength={VENUE_LIMITS.eventDescription}
          disabled={save.isPending}
        />
        <FormField
          label='Infos pratiques'
          value={editing.draft.info}
          onChangeText={setField('info')}
          multiline
          maxLength={VENUE_LIMITS.eventInfo}
          placeholder='Ex. Entrée libre, DJ set dès 22h, vestiaire sur place'
          disabled={save.isPending}
        />
        <FormField
          label='Date'
          value={editing.draft.date}
          onChangeText={setField('date')}
          placeholder='JJ/MM/AAAA'
          keyboardType='numbers-and-punctuation'
          disabled={save.isPending}
        />
        <View style={styles.times}>
          <View style={styles.time}>
            <FormField
              label='Début'
              value={editing.draft.start}
              onChangeText={setField('start')}
              placeholder='21:00'
              keyboardType='numbers-and-punctuation'
              disabled={save.isPending}
            />
          </View>
          <View style={styles.time}>
            <FormField
              label='Fin'
              value={editing.draft.end}
              onChangeText={setField('end')}
              placeholder='02:00'
              keyboardType='numbers-and-punctuation'
              disabled={save.isPending}
            />
          </View>
        </View>
        <ToggleRow
          label='Visible des utilisateurs'
          hint='Désactivé, l’événement reste un brouillon que toi seul vois.'
          value={editing.draft.published}
          disabled={save.isPending}
          onChange={(next) =>
            setEditing((current) =>
              current ? { ...current, draft: { ...current.draft, published: next } } : current,
            )
          }
          testID='event-published'
        />
        {error ? <Notice kind='error' text={error} /> : null}
        <PrimaryButton
          label='Enregistrer'
          onPress={() => void submit()}
          busy={save.isPending}
          testID='event-save'
        />
        <SecondaryButton
          label='Annuler'
          onPress={() => {
            setEditing(null);
            setError(null);
          }}
          disabled={save.isPending}
        />
      </View>
    );

  return (
    <>
      <PrimaryButton
        label='Nouvel événement'
        onPress={() => {
          setNotice(null);
          setEditing({ draft: EMPTY });
        }}
        testID='event-new'
      />
      {notice ? <Notice kind={notice.kind} text={notice.text} /> : null}
      {events.isLoading ? (
        <LoadingState label='Chargement des événements…' />
      ) : events.isError ? (
        <ErrorState
          error={events.error}
          title='Événements indisponibles'
          onRetry={() => void events.refetch()}
        />
      ) : !events.data?.length ? (
        <EmptyState
          icon='✦'
          title='Aucun événement'
          body='Crée ton premier événement pour qu’il apparaisse auprès des utilisateurs de ta ville.'
        />
      ) : (
        events.data.map((event) => (
          <View key={event.id} style={proStyles.card} testID={`event-${event.id}`}>
            <Text style={proStyles.cardTitle}>{event.name}</Text>
            <Text style={proStyles.body}>{formatEventWhen(event.starts_at)}</Text>
            <Text style={[proStyles.tag, !event.is_published && proStyles.tagOff]}>
              {event.is_published ? 'Publié' : 'Brouillon'}
            </Text>
            {event.is_published ? (
              <Text style={proStyles.muted} testID={`event-interest-${event.id}`}>
                {interest.isError
                  ? 'Compteurs indisponibles pour le moment.'
                  : `${totals.get(event.id)?.interested ?? 0} intéressé(s) · ${totals.get(event.id)?.going ?? 0} y vont`}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <View style={styles.action}>
                <SecondaryButton
                  label='Modifier'
                  onPress={() => {
                    setNotice(null);
                    setEditing({ id: event.id, draft: draftFrom(event) });
                  }}
                />
              </View>
              <View style={styles.action}>
                {confirmId === event.id ? (
                  <SecondaryButton
                    label='Confirmer'
                    danger
                    onPress={() => void confirmRemove(event.id)}
                    disabled={remove.isPending}
                  />
                ) : (
                  <SecondaryButton
                    label='Supprimer'
                    danger
                    onPress={() => setConfirmId(event.id)}
                  />
                )}
              </View>
            </View>
          </View>
        ))
      )}
    </>
  );
}

const styles = StyleSheet.create({
  times: { flexDirection: 'row', gap: 10 },
  time: { flex: 1 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
});
