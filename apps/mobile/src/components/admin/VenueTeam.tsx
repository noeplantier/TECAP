import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useVenueTeam, useVenueTeamActions } from '../../hooks';
import { isValidEmail } from '../../lib/preregistration';
import { describeError, type VenueTeamMember } from '../../services';
import { colors, spacing, typography } from '../../theme';
import { TextField } from '../preregister/Fields';
import { Badge, Card, ErrorState, LoadingState, Pill, SecondaryButton, SectionTitle } from '../ui';

const ROLE_LABELS = { owner: 'Gérant', staff: 'Équipe' } as const;

/**
 * Who manages a venue. An owner edits the sheet; the team manages events and offers. Only TÉCAP
 * sees this list, and only an account that already exists can be added.
 */
export function VenueTeam({ venueId }: { venueId: string }) {
  const team = useVenueTeam(venueId);
  const { add, setRole, remove } = useVenueTeamActions(venueId);
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState<'owner' | 'staff'>('staff');
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const busy = add.isPending || setRole.isPending || remove.isPending;

  const fail = (error: unknown) => setNotice({ ok: false, text: describeError(error).message });

  const submit = () => {
    if (!isValidEmail(email.trim())) {
      setNotice({ ok: false, text: 'Indique une adresse e-mail valide.' });
      return;
    }
    setNotice(null);
    add.mutate(
      { email, role: newRole },
      {
        onSuccess: (result) => {
          if (result === 'added') setEmail('');
          setNotice(
            result === 'added'
              ? { ok: true, text: 'Accès ajouté.' }
              : result === 'already_member'
                ? { ok: false, text: 'Ce compte a déjà accès à ce lieu.' }
                : {
                    ok: false,
                    text: 'Aucun compte avec cette adresse : la personne doit d’abord s’inscrire.',
                  },
          );
        },
        onError: fail,
      },
    );
  };

  const toggleRole = (member: VenueTeamMember) => {
    setNotice(null);
    setRole.mutate(
      { userId: member.userId, role: member.role === 'owner' ? 'staff' : 'owner' },
      { onError: fail },
    );
  };

  const drop = (userId: string) => {
    if (removing !== userId) {
      setRemoving(userId);
      return;
    }
    setRemoving(null);
    setNotice(null);
    remove.mutate(userId, {
      onSuccess: () => setNotice({ ok: true, text: 'Accès retiré.' }),
      onError: fail,
    });
  };

  return (
    <View style={styles.box} testID='venue-team'>
      <SectionTitle title='Accès au lieu' />
      <Text style={styles.copy}>
        Un gérant modifie la fiche ; l’équipe gère les événements et les offres.
      </Text>
      {team.isLoading ? (
        <LoadingState label='Chargement des accès…' />
      ) : team.isError ? (
        <ErrorState
          error={team.error}
          title='Accès indisponibles'
          onRetry={() => void team.refetch()}
        />
      ) : !team.data?.length ? (
        <Text style={styles.copy}>Personne pour l’instant : ce lieu n’a pas encore de gérant.</Text>
      ) : (
        team.data.map((member) => (
          <Card key={member.userId} tone='neutral'>
            <View style={styles.row}>
              <Text style={styles.name}>{member.firstName}</Text>
              <Badge
                label={ROLE_LABELS[member.role]}
                tone={member.role === 'owner' ? 'pink' : 'neutral'}
              />
            </View>
            <Text style={styles.copy}>{member.email}</Text>
            <SecondaryButton
              label={member.role === 'owner' ? 'Passer en équipe' : 'Nommer gérant'}
              onPress={() => toggleRole(member)}
              disabled={busy}
              testID={`team-role-${member.userId}`}
            />
            <SecondaryButton
              label={removing === member.userId ? 'Confirmer le retrait' : 'Retirer l’accès'}
              tone='danger'
              onPress={() => drop(member.userId)}
              disabled={busy}
              testID={`team-remove-${member.userId}`}
            />
          </Card>
        ))
      )}
      <TextField
        label='E-mail du compte à ajouter'
        value={email}
        onChangeText={setEmail}
        keyboardType='email-address'
        autoCapitalize='none'
        testID='team-email'
      />
      <View style={styles.pills} accessibilityRole='radiogroup'>
        {(['staff', 'owner'] as const).map((role) => (
          <Pill
            key={role}
            label={ROLE_LABELS[role]}
            role='radio'
            selected={newRole === role}
            onPress={() => setNewRole(role)}
            testID={`team-new-${role}`}
          />
        ))}
      </View>
      <SecondaryButton label='Donner accès' onPress={submit} disabled={busy} testID='team-add' />
      {notice ? (
        <Text
          style={notice.ok ? styles.ok : styles.error}
          accessibilityRole={notice.ok ? undefined : 'alert'}
          accessibilityLiveRegion='polite'
          testID='team-notice'
        >
          {notice.text}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  name: { ...typography.cardTitle, color: colors.text, flex: 1 },
  copy: { ...typography.bodySmall, color: colors.mutedStrong },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ok: { ...typography.bodySmall, color: colors.green },
  error: { ...typography.bodySmall, color: colors.danger },
});
