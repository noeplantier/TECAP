import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { QrPreview } from '../components/admin/QrPreview';
import {
  Badge,
  Card,
  CenteredModal,
  Dropdown,
  EmptyState,
  ErrorState,
  LoadingState,
  Pill,
  PrimaryButton,
  ScreenHeader,
  SecondaryButton,
} from '../components/ui';
import {
  useAdminVenues,
  useCreateQrLink,
  useIsAdmin,
  useQrLinks,
  useRegenerateQrLink,
  useRevokeQrLink,
} from '../hooks';
import { qrBase, qrFileName, qrPng, qrSvg, qrUrl } from '../lib/qr';
import { canExportFiles, downloadDataUrl, downloadSvg, printHtml } from '../lib/qrExport';
import { buildSheetHtml, supportLabel, SUPPORTS } from '../lib/qrSheets';
import { describeError, type AdminVenue, type QrLink, type QrSupport } from '../services';
import { colors, spacing, typography } from '../theme';

type Props = { navigation?: { navigate?: (screen: string) => void; goBack?: () => void } };
type Pending = { kind: 'revoke' | 'regenerate'; link: QrLink };

/**
 * TÉCAP admin: the QR codes of a venue. Create one per support, look at it, save it as SVG or
 * PNG, print its sheet, revoke it or replace it. Who may do what is decided by the database.
 */
export function AdminQrScreen({ navigation }: Props) {
  const admin = useIsAdmin();
  const back = () =>
    navigation?.goBack ? navigation.goBack() : navigation?.navigate?.('MainTabs');
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps='handled'
    >
      <View style={styles.column}>
        <ScreenHeader
          kicker='TÉCAP PRO · ADMIN'
          title='Codes QR'
          subtitle='Un code par lieu et par support, à imprimer et à poser.'
          onBack={back}
        />
        {admin.isLoading ? (
          <LoadingState label='Vérification de ton accès…' />
        ) : admin.isError ? (
          <ErrorState
            error={admin.error}
            title='Accès indisponible'
            onRetry={() => void admin.refetch()}
          />
        ) : admin.data !== true ? (
          <EmptyState
            icon='✦'
            title='Réservé à l’équipe TÉCAP'
            body='Cet outil crée et révoque les codes QR des lieux partenaires.'
          />
        ) : (
          <Tools />
        )}
      </View>
    </ScrollView>
  );
}

function Tools() {
  const venues = useAdminVenues(true);
  const [venueId, setVenueId] = useState('');
  const venue = venues.data?.find((item) => item.id === venueId);
  return (
    <>
      {qrBase ? (
        <Text style={styles.copy} testID='qr-base'>
          Les codes ouvrent {qrBase}/j/… Vérifie que c’est bien le domaine officiel avant
          d’imprimer.
        </Text>
      ) : (
        <Card tone='gold' testID='qr-base-missing'>
          <Text style={styles.title}>Domaine des QR non configuré</Text>
          <Text style={styles.copy}>
            Renseigne EXPO_PUBLIC_QR_BASE_URL avec l’adresse publique de TÉCAP (https). Sans elle,
            aucun aperçu ni export n’est proposé : un code imprimé avec une mauvaise adresse ne mène
            nulle part.
          </Text>
        </Card>
      )}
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
          body='Crée d’abord un lieu partenaire pour lui attribuer un code.'
        />
      ) : (
        <>
          <Dropdown
            label='Lieu'
            value={venueId}
            placeholder='Choisir un lieu'
            options={venues.data.map((item) => ({
              value: item.id,
              label: item.name,
              description: item.citySlug,
            }))}
            onChange={setVenueId}
            testID='venue-picker'
          />
          {venue ? <VenueCodes venue={venue} /> : null}
        </>
      )}
    </>
  );
}

function VenueCodes({ venue }: { venue: AdminVenue }) {
  const links = useQrLinks(venue.id);
  const create = useCreateQrLink(venue.id);
  const revoke = useRevokeQrLink(venue.id);
  const regenerate = useRegenerateQrLink(venue.id);
  const [support, setSupport] = useState<QrSupport>('coaster');
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const busy = create.isPending || revoke.isPending || regenerate.isPending;

  const fail = (error: unknown) => setMessage({ ok: false, text: describeError(error).message });
  const confirm = () => {
    if (!pending) return;
    const { kind, link } = pending;
    setPending(null);
    setMessage(null);
    if (kind === 'revoke') {
      revoke.mutate(link.id, {
        onSuccess: () =>
          setMessage({ ok: true, text: 'Code révoqué. Ses chiffres restent comptés.' }),
        onError: fail,
      });
    } else {
      regenerate.mutate(link.id, {
        onSuccess: () =>
          setMessage({
            ok: true,
            text: 'Nouveau code créé, l’ancien est révoqué. Remplace le support imprimé.',
          }),
        onError: fail,
      });
    }
  };

  return (
    <>
      <Card>
        <Text style={styles.title}>Nouveau code pour {venue.name}</Text>
        <View style={styles.pills} accessibilityRole='radiogroup'>
          {SUPPORTS.map((item) => (
            <Pill
              key={item.key}
              label={item.label}
              role='radio'
              selected={item.key === support}
              onPress={() => setSupport(item.key)}
            />
          ))}
        </View>
        <PrimaryButton
          label={`Créer le code · ${supportLabel(support)}`}
          busyLabel='Création…'
          busy={create.isPending}
          disabled={busy}
          testID='create-code'
          onPress={() => {
            setMessage(null);
            create.mutate(support, {
              onSuccess: () => setMessage({ ok: true, text: 'Code créé.' }),
              onError: fail,
            });
          }}
        />
      </Card>
      {message ? (
        <Text
          style={message.ok ? styles.ok : styles.error}
          accessibilityRole={message.ok ? undefined : 'alert'}
          accessibilityLiveRegion='polite'
          testID='message'
        >
          {message.text}
        </Text>
      ) : null}
      {links.isLoading ? (
        <LoadingState label='Chargement des codes…' />
      ) : links.isError ? (
        <ErrorState
          error={links.error}
          title='Codes indisponibles'
          onRetry={() => void links.refetch()}
        />
      ) : !links.data?.length ? (
        <EmptyState icon='▦' title='Aucun code pour ce lieu' body='Crée le premier ci-dessus.' />
      ) : (
        links.data.map((link) => (
          <LinkCard
            key={link.id}
            link={link}
            venue={venue}
            disabled={busy}
            onAsk={(kind) => setPending({ kind, link })}
            onNote={setMessage}
          />
        ))
      )}
      <CenteredModal
        visible={pending !== null}
        onClose={() => setPending(null)}
        accessibilityLabel='Confirmation'
        tone='gold'
      >
        {pending ? (
          <View style={styles.modal}>
            <Text style={styles.title}>
              {pending.kind === 'revoke' ? 'Révoquer ce code ?' : 'Remplacer ce code ?'}
            </Text>
            <Text style={styles.copy}>
              {pending.kind === 'revoke'
                ? `Le code ${pending.link.code} (${supportLabel(pending.link.support)}) ne fonctionnera plus : une personne qui le scanne verra « QR code plus actif ». Ses scans et ses préinscriptions restent comptés.`
                : `Le code ${pending.link.code} (${supportLabel(pending.link.support)}) sera révoqué et remplacé par un nouveau, pour le même lieu. Il faudra réimprimer le support. Les chiffres du lieu ne changent pas.`}
            </Text>
            <PrimaryButton
              label={pending.kind === 'revoke' ? 'Révoquer' : 'Remplacer'}
              onPress={confirm}
              testID='confirm-action'
            />
            <SecondaryButton label='Annuler' onPress={() => setPending(null)} />
          </View>
        ) : null}
      </CenteredModal>
    </>
  );
}

function LinkCard({
  link,
  venue,
  disabled,
  onAsk,
  onNote,
}: {
  link: QrLink;
  venue: AdminVenue;
  disabled: boolean;
  onAsk: (kind: Pending['kind']) => void;
  onNote: (note: { ok: boolean; text: string } | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const url = qrBase ? qrUrl(qrBase, link.code) : null;
  const canSave = Boolean(url) && canExportFiles();
  const refused = () =>
    onNote({
      ok: false,
      text: qrBase
        ? 'Les exports sont disponibles dans le navigateur, pas dans l’application.'
        : 'Domaine des QR non configuré.',
    });

  const saveSvg = () => {
    if (!url || !canSave) return refused();
    downloadSvg(qrFileName(venue.slug, link.support, link.code, 'svg'), qrSvg(url));
  };
  const savePng = async () => {
    if (!url || !canSave) return refused();
    try {
      downloadDataUrl(qrFileName(venue.slug, link.support, link.code, 'png'), await qrPng(url));
    } catch (error) {
      onNote({ ok: false, text: describeError(error).message });
    }
  };
  const print = () => {
    if (!url || !canSave) return refused();
    const opened = printHtml(
      buildSheetHtml({
        support: link.support,
        venueName: venue.name,
        url,
        code: link.code,
        svg: qrSvg(url),
      }),
    );
    if (!opened) onNote({ ok: false, text: 'Le navigateur a bloqué l’ouverture de la planche.' });
  };

  return (
    <Card tone={link.isActive ? 'pink' : 'neutral'} testID={`link-${link.code}`}>
      <View style={styles.row}>
        <Text style={styles.title}>{supportLabel(link.support)}</Text>
        <Badge
          label={link.isActive ? 'Actif' : 'Révoqué'}
          tone={link.isActive ? 'pink' : 'neutral'}
        />
      </View>
      <Text style={styles.copy}>
        {link.scans} scan{link.scans > 1 ? 's' : ''} · {link.registrations} préinscription
        {link.registrations > 1 ? 's' : ''} · {link.validated} validée
        {link.validated > 1 ? 's' : ''}
      </Text>
      <Text style={styles.code} selectable>
        {url ?? `Code ${link.code}`}
      </Text>
      {link.isActive && url ? (
        <>
          <SecondaryButton
            label={open ? 'Masquer le QR' : 'Voir le QR'}
            onPress={() => setOpen((value) => !value)}
            testID={`toggle-${link.code}`}
          />
          {open ? (
            <View style={styles.preview}>
              <QrPreview url={url} />
            </View>
          ) : null}
          <View style={styles.actions}>
            <SecondaryButton
              label='SVG'
              onPress={saveSvg}
              style={styles.half}
              testID={`svg-${link.code}`}
            />
            <SecondaryButton
              label='PNG'
              onPress={() => void savePng()}
              style={styles.half}
              testID={`png-${link.code}`}
            />
          </View>
          <SecondaryButton
            label='Imprimer la planche'
            onPress={print}
            testID={`print-${link.code}`}
          />
        </>
      ) : null}
      <View style={styles.actions}>
        <SecondaryButton
          label='Remplacer'
          tone='gold'
          disabled={disabled}
          onPress={() => onAsk('regenerate')}
          style={styles.half}
          testID={`regenerate-${link.code}`}
        />
        {link.isActive ? (
          <SecondaryButton
            label='Révoquer'
            tone='danger'
            disabled={disabled}
            onPress={() => onAsk('revoke')}
            style={styles.half}
            testID={`revoke-${link.code}`}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  page: { flexGrow: 1, padding: spacing.lg, paddingBottom: 60 },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: spacing.md },
  title: { ...typography.cardTitle, color: colors.text, flex: 1 },
  copy: { ...typography.body, color: colors.mutedStrong },
  code: { ...typography.bodySmall, color: colors.muted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  preview: { alignItems: 'center' },
  modal: { padding: spacing.lg, gap: spacing.md },
  ok: { ...typography.bodySmall, color: colors.green },
  error: { ...typography.bodySmall, color: colors.danger },
});
