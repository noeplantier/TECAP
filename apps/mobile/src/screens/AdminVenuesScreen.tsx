import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AdminGate, type AdminNavigation } from '../components/admin/AdminGate';
import { VenueTeam } from '../components/admin/VenueTeam';
import { TextField } from '../components/preregister/Fields';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Pill,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  ToggleRow,
} from '../components/ui';
import { useAdminVenueRecords, useSaveAdminVenue } from '../hooks';
import {
  emptyVenueInput,
  STATUSES,
  statusLabel,
  validateVenueInput,
  type VenueErrors,
} from '../lib/adminVenues';
import { cityName } from '../lib/figures';
import { PLAN_INFO, planLabel } from '../lib/pro';
import { PILOT_ZONES } from '../lib/zones';
import {
  describeError,
  PartialVenueSaveError,
  type AdminVenueInput,
  type AdminVenueRecord,
} from '../services';
import { colors, spacing, typography } from '../theme';

const PLANS = Object.keys(PLAN_INFO) as (keyof typeof PLAN_INFO)[];

/**
 * TÉCAP admin: partner venues. Status and plan are labels set by the team; no payment, no
 * subscription. A venue created here has no partner account yet: it is a prospect.
 */
export function AdminVenuesScreen({ navigation }: { navigation?: AdminNavigation }) {
  return (
    <AdminGate
      navigation={navigation}
      title='Lieux partenaires'
      subtitle='Statut, formule et contact de chaque lieu.'
    >
      <Venues navigation={navigation} />
    </AdminGate>
  );
}

type Editing = { id: string | null; input: AdminVenueInput };

function toInput(venue: AdminVenueRecord): AdminVenueInput {
  return {
    name: venue.name,
    citySlug: venue.citySlug,
    plan: venue.plan,
    isPublished: venue.isPublished,
    status: venue.status,
    contactName: venue.contactName,
    contactEmail: venue.contactEmail,
    contactPhone: venue.contactPhone,
  };
}

function Venues({ navigation }: { navigation?: AdminNavigation }) {
  const venues = useAdminVenueRecords(true);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (editing) {
    return (
      <VenueForm
        editing={editing}
        onDone={(text) => {
          setEditing(null);
          setMessage(text);
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }
  return (
    <>
      <PrimaryButton
        label='Nouveau lieu'
        onPress={() => {
          setMessage(null);
          setEditing({ id: null, input: emptyVenueInput(PILOT_ZONES[0]?.slug ?? '') });
        }}
        testID='new-venue'
      />
      {message ? (
        <Text style={styles.ok} accessibilityLiveRegion='polite' testID='venues-message'>
          {message}
        </Text>
      ) : null}
      {venues.isLoading ? (
        <LoadingState label='Chargement des lieux…' />
      ) : venues.isError ? (
        <ErrorState
          error={venues.error}
          title='Lieux indisponibles'
          onRetry={() => void venues.refetch()}
        />
      ) : !venues.data?.length ? (
        <EmptyState
          icon='⌁'
          title='Aucun lieu'
          body='Ajoute le premier lieu partenaire avec le bouton ci-dessus.'
        />
      ) : (
        venues.data.map((venue) => (
          <Pressable
            key={venue.id}
            accessibilityRole='button'
            accessibilityLabel={`Modifier ${venue.name}`}
            onPress={() => {
              setMessage(null);
              setEditing({ id: venue.id, input: toInput(venue) });
            }}
            testID={`venue-${venue.slug}`}
          >
            <Card tone={venue.status === 'active' ? 'pink' : 'neutral'}>
              <View style={styles.row}>
                <Text style={styles.title}>{venue.name}</Text>
                <Badge
                  label={statusLabel(venue.status)}
                  tone={venue.status === 'active' ? 'pink' : 'neutral'}
                />
              </View>
              <Text style={styles.copy}>
                {cityName(venue.citySlug)} · {planLabel(venue.plan) ?? 'Formule à définir'} ·{' '}
                {venue.isPublished ? 'Visible' : 'Pas visible'}
              </Text>
            </Card>
          </Pressable>
        ))
      )}
      <SecondaryButton label='Codes QR' onPress={() => navigation?.navigate?.('AdminQr')} />
    </>
  );
}

function VenueForm({
  editing,
  onDone,
  onCancel,
}: {
  editing: Editing;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const save = useSaveAdminVenue();
  const [input, setInput] = useState(editing.input);
  const [errors, setErrors] = useState<VenueErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const set = <K extends keyof AdminVenueInput>(key: K, value: AdminVenueInput[K]) =>
    setInput((current) => ({ ...current, [key]: value }));

  const submit = () => {
    const found = validateVenueInput(input);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) return;
    save.mutate(
      { id: editing.id, input },
      {
        onSuccess: () =>
          onDone(
            editing.id
              ? 'Lieu mis à jour.'
              : 'Lieu créé. Ses codes QR se créent depuis « Codes QR ».',
          ),
        onError: (error) =>
          setFailure(
            error instanceof PartialVenueSaveError
              ? `${error.message} Rouvre le lieu et enregistre à nouveau.`
              : describeError(error).message,
          ),
      },
    );
  };

  return (
    <>
      <SectionTitle title={editing.id ? 'Modifier le lieu' : 'Nouveau lieu'} />
      <TextField
        label='Nom du lieu'
        value={input.name}
        onChangeText={(text) => set('name', text)}
        maxLength={80}
        error={errors.name}
        testID='venue-name'
      />
      <Text style={styles.label}>Ville</Text>
      <View style={styles.pills} accessibilityRole='radiogroup'>
        {PILOT_ZONES.map((zone) => (
          <Pill
            key={zone.slug}
            label={zone.name}
            role='radio'
            selected={input.citySlug === zone.slug}
            onPress={() => set('citySlug', zone.slug)}
            testID={`venue-city-${zone.slug}`}
          />
        ))}
      </View>
      {errors.citySlug ? <Text style={styles.error}>{errors.citySlug}</Text> : null}
      <Text style={styles.label}>Statut du partenariat</Text>
      <View style={styles.pills} accessibilityRole='radiogroup'>
        {STATUSES.map((item) => (
          <Pill
            key={item.key}
            label={item.label}
            role='radio'
            selected={input.status === item.key}
            onPress={() => set('status', item.key)}
            testID={`venue-status-${item.key}`}
          />
        ))}
      </View>
      <Text style={styles.label}>Formule (étiquette, sans paiement)</Text>
      <View style={styles.pills} accessibilityRole='radiogroup'>
        <Pill
          label='À définir'
          role='radio'
          selected={input.plan === null}
          onPress={() => set('plan', null)}
          testID='venue-plan-none'
        />
        {PLANS.map((plan) => (
          <Pill
            key={plan}
            label={PLAN_INFO[plan].label}
            role='radio'
            selected={input.plan === plan}
            onPress={() => set('plan', plan)}
            testID={`venue-plan-${plan}`}
          />
        ))}
      </View>
      <ToggleRow
        label='Visible des utilisateurs'
        hint='À activer une fois la fiche vérifiée.'
        value={input.isPublished}
        onChange={(value) => set('isPublished', value)}
        testID='venue-published'
      />
      <Text style={styles.copy}>
        Contact : visible de TÉCAP et du lieu uniquement, jamais des utilisateurs.
      </Text>
      <TextField
        label='Nom du contact'
        value={input.contactName}
        onChangeText={(text) => set('contactName', text)}
        optional
        testID='venue-contact-name'
      />
      <TextField
        label='E-mail du contact'
        value={input.contactEmail}
        onChangeText={(text) => set('contactEmail', text)}
        keyboardType='email-address'
        autoCapitalize='none'
        optional
        error={errors.contactEmail}
        testID='venue-contact-email'
      />
      <TextField
        label='Téléphone du contact'
        value={input.contactPhone}
        onChangeText={(text) => set('contactPhone', text)}
        keyboardType='phone-pad'
        optional
        error={errors.contactPhone}
        testID='venue-contact-phone'
      />
      {failure ? (
        <Text style={styles.error} accessibilityRole='alert' testID='venue-failure'>
          {failure}
        </Text>
      ) : null}
      <PrimaryButton
        label='Enregistrer'
        busyLabel='Enregistrement…'
        busy={save.isPending}
        onPress={submit}
        testID='save-venue'
      />
      <SecondaryButton label='Annuler' onPress={onCancel} disabled={save.isPending} />
      {/* A venue must exist before anyone can be given access to it. */}
      {editing.id ? <VenueTeam venueId={editing.id} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.cardTitle, color: colors.text, flex: 1 },
  copy: { ...typography.bodySmall, color: colors.mutedStrong },
  label: { ...typography.bodySmall, color: colors.text, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ok: { ...typography.bodySmall, color: colors.green },
  error: { ...typography.bodySmall, color: colors.danger },
});
