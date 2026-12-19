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
import { Pill, ToggleRow } from '../../components/ui';
import {
  useDeleteVenueOffer,
  useSaveVenueOffer,
  useVenueEvents,
  useVenueOffers,
} from '../../hooks';
import {
  formatFrenchDate,
  OFFER_KINDS,
  offerKindLabel,
  parseOfferDraft,
  VENUE_LIMITS,
  type OfferDraft,
} from '../../lib/pro';
import { describeError, type VenueOffer } from '../../services';
import { ProGate, type ProNavigation } from './ProGate';

const EMPTY: OfferDraft = {
  title: '',
  description: '',
  until: '',
  kind: 'other',
  eventId: null,
  published: true,
};

export function ProOffersScreen({ navigation }: { navigation: ProNavigation }) {
  return (
    <ProGate
      navigation={navigation}
      title='Offres exclusives'
      subtitle='Une offre réservée aux utilisateurs TÉCAP, pour donner envie de revenir.'
    >
      {(venue) => <Offers venueId={venue.id} />}
    </ProGate>
  );
}

function Offers({ venueId }: { venueId: string }) {
  const offers = useVenueOffers(venueId);
  const save = useSaveVenueOffer(venueId);
  const remove = useDeleteVenueOffer(venueId);
  const events = useVenueEvents(venueId);
  const [editing, setEditing] = useState<{ id?: string; draft: OfferDraft } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const setField = (key: keyof OfferDraft) => (value: string) => {
    setError(null);
    setEditing((current) =>
      current ? { ...current, draft: { ...current.draft, [key]: value } } : current,
    );
  };

  const submit = async () => {
    if (!editing) return;
    const parsed = parseOfferDraft(editing.draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    try {
      await save.mutateAsync({
        id: editing.id,
        title: parsed.title,
        description: parsed.description,
        validUntil: parsed.validUntil,
        kind: parsed.kind,
        eventId: parsed.eventId,
        published: editing.draft.published,
      });
      setEditing(null);
      setNotice({ kind: 'success', text: editing.id ? 'Offre mise à jour.' : 'Offre créée.' });
    } catch (failure) {
      setError(`${describeError(failure).message} L’offre n’a pas été enregistrée.`);
    }
  };

  const confirmRemove = async (id: string) => {
    try {
      await remove.mutateAsync(id);
      setConfirmId(null);
      setNotice({ kind: 'success', text: 'Offre supprimée.' });
    } catch (failure) {
      setNotice({
        kind: 'error',
        text: `${describeError(failure).message} L’offre n’a pas été supprimée.`,
      });
    }
  };

  const edit = (offer: VenueOffer) => {
    setNotice(null);
    setEditing({
      id: offer.id,
      draft: {
        title: offer.title,
        description: offer.description,
        until: formatFrenchDate(new Date(offer.valid_until)),
        kind: offer.kind,
        eventId: offer.event_id,
        published: offer.is_published,
      },
    });
  };

  if (editing)
    return (
      <View style={proStyles.card} testID='offer-form'>
        <Text style={proStyles.cardTitle}>
          {editing.id ? 'Modifier l’offre' : 'Nouvelle offre'}
        </Text>
        <Text style={proStyles.cardTitle}>Type d’offre</Text>
        <View style={styles.pills} accessibilityRole='radiogroup'>
          {OFFER_KINDS.map((item) => (
            <Pill
              key={item.key}
              label={item.label}
              role='radio'
              selected={editing.draft.kind === item.key}
              disabled={save.isPending}
              onPress={() => {
                setError(null);
                setEditing((current) =>
                  current ? { ...current, draft: { ...current.draft, kind: item.key } } : current,
                );
              }}
              testID={`offer-kind-${item.key}`}
            />
          ))}
        </View>
        {editing.draft.kind === 'event' ? (
          <View testID='offer-event-choice'>
            <Text style={proStyles.cardTitle}>Événement concerné</Text>
            {!events.data?.length ? (
              <Text style={proStyles.muted}>
                Crée d’abord un événement pour y rattacher cette offre.
              </Text>
            ) : (
              <View style={styles.pills} accessibilityRole='radiogroup'>
                {events.data.map((event) => (
                  <Pill
                    key={event.id}
                    label={event.name}
                    role='radio'
                    selected={editing.draft.eventId === event.id}
                    disabled={save.isPending}
                    onPress={() => {
                      setError(null);
                      setEditing((current) =>
                        current
                          ? { ...current, draft: { ...current.draft, eventId: event.id } }
                          : current,
                      );
                    }}
                    testID={`offer-event-${event.id}`}
                  />
                ))}
              </View>
            )}
          </View>
        ) : null}
        <FormField
          label='Titre'
          value={editing.draft.title}
          onChangeText={setField('title')}
          maxLength={VENUE_LIMITS.offerTitle}
          placeholder='Ex. Un cocktail offert'
          disabled={save.isPending}
        />
        <FormField
          label='Conditions'
          value={editing.draft.description}
          onChangeText={setField('description')}
          multiline
          maxLength={VENUE_LIMITS.offerDescription}
          placeholder='Comment en profiter'
          disabled={save.isPending}
        />
        <FormField
          label='Valable jusqu’au'
          value={editing.draft.until}
          onChangeText={setField('until')}
          placeholder='JJ/MM/AAAA'
          keyboardType='numbers-and-punctuation'
          helper='L’offre reste valable jusqu’à la fin de ce jour.'
          disabled={save.isPending}
        />
        <ToggleRow
          label='Visible des utilisateurs'
          value={editing.draft.published}
          disabled={save.isPending}
          onChange={(next) =>
            setEditing((current) =>
              current ? { ...current, draft: { ...current.draft, published: next } } : current,
            )
          }
          testID='offer-published'
        />
        {error ? <Notice kind='error' text={error} /> : null}
        <PrimaryButton
          label='Enregistrer'
          onPress={() => void submit()}
          busy={save.isPending}
          testID='offer-save'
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
        label='Nouvelle offre'
        onPress={() => {
          setNotice(null);
          setEditing({ draft: EMPTY });
        }}
        testID='offer-new'
      />
      {notice ? <Notice kind={notice.kind} text={notice.text} /> : null}
      {offers.isLoading ? (
        <LoadingState label='Chargement des offres…' />
      ) : offers.isError ? (
        <ErrorState
          error={offers.error}
          title='Offres indisponibles'
          onRetry={() => void offers.refetch()}
        />
      ) : !offers.data?.length ? (
        <EmptyState
          icon='✦'
          title='Aucune offre'
          body='Crée une offre exclusive pour les utilisateurs TÉCAP.'
        />
      ) : (
        offers.data.map((offer) => {
          const expired = new Date(offer.valid_until).getTime() <= Date.now();
          return (
            <View key={offer.id} style={proStyles.card} testID={`offer-${offer.id}`}>
              <Text style={proStyles.cardTitle}>{offer.title}</Text>
              <Text style={proStyles.muted}>{offerKindLabel(offer.kind)}</Text>
              <Text style={proStyles.body}>
                Jusqu’au {formatFrenchDate(new Date(offer.valid_until))}
              </Text>
              <Text style={[proStyles.tag, (expired || !offer.is_published) && proStyles.tagOff]}>
                {expired ? 'Expirée' : offer.is_published ? 'Publiée' : 'Brouillon'}
              </Text>
              <View style={styles.actions}>
                <View style={styles.action}>
                  <SecondaryButton label='Modifier' onPress={() => edit(offer)} />
                </View>
                <View style={styles.action}>
                  {confirmId === offer.id ? (
                    <SecondaryButton
                      label='Confirmer'
                      danger
                      onPress={() => void confirmRemove(offer.id)}
                      disabled={remove.isPending}
                    />
                  ) : (
                    <SecondaryButton
                      label='Supprimer'
                      danger
                      onPress={() => setConfirmId(offer.id)}
                    />
                  )}
                </View>
              </View>
            </View>
          );
        })
      )}
    </>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
});
