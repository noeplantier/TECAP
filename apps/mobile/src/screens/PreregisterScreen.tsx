import { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { ConsentRow, Stepper, TextField, type StepState } from '../components/preregister/Fields';
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Pill,
  PrimaryButton,
  SecondaryButton,
} from '../components/ui';
import { useQrScan, useRegisterPreregistration } from '../hooks';
import {
  confirmationMailMode,
  emptyValues,
  legalLinks,
  normalizeCode,
  parseAge,
  validatePreregistration,
  withConsistentConsents,
  type PreregistrationErrors,
  type PreregistrationValues,
} from '../lib/preregistration';
import { InstallCard } from '../components/pwa/PwaPrompts';
import { isBackendEnabled } from '../lib/runtime';
import { DEFAULT_ZONE, PILOT_ZONES } from '../lib/zones';
import { describeError, type RegistrationOutcome } from '../services';
import { colors, spacing, typography } from '../theme';

type Props = {
  navigation?: { navigate?: (screen: string) => void; goBack?: () => void };
  /** `code` comes from the printed QR (`/j/:code`); without it this is the plain web sign-up. */
  route?: { params?: { code?: string } };
};

type Where = { slug: string; name: string };

/**
 * Pre-registration page, reached by scanning a venue's QR code (`/j/:code`) or directly
 * (`/preinscription`). Scanne → Inscris-toi → Rejoins. The scan is recorded once when the page
 * opens; the code stays with the form, so the sign-up keeps its source.
 */
export function PreregisterScreen({ navigation, route }: Props) {
  const code = normalizeCode(route?.params?.code);
  const badLink = route?.params?.code !== undefined && code === null;
  const scan = useQrScan(code);
  const register = useRegisterPreregistration();
  const [withoutCode, setWithoutCode] = useState(false);
  const [zoneSlug, setZoneSlug] = useState(DEFAULT_ZONE.slug);
  const [values, setValues] = useState<PreregistrationValues>(() => emptyValues());
  const [errors, setErrors] = useState<PreregistrationErrors>({});
  const [triedToSend, setTriedToSend] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [outcome, setOutcome] = useState<RegistrationOutcome | null>(null);
  const [sendError, setSendError] = useState<unknown>(null);
  const [trap, setTrap] = useState('');
  const ageRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);

  const scanned = scan.data && scan.data.valid ? scan.data : null;
  const source = scanned && code ? code : undefined;
  const place: Where = scanned
    ? { slug: scanned.citySlug, name: scanned.cityName }
    : (PILOT_ZONES.find((zone) => zone.slug === zoneSlug) ?? DEFAULT_ZONE);
  const form = { ...values, citySlug: place.slug };

  const set = <K extends keyof PreregistrationValues>(key: K, value: PreregistrationValues[K]) => {
    const next = withConsistentConsents({ ...form, [key]: value });
    setValues(next);
    // Once the person has tried to send, the messages follow what they type.
    if (triedToSend) setErrors(validatePreregistration(next));
  };

  const send = () => {
    const clean = withConsistentConsents(form);
    const found = validatePreregistration(clean);
    setTriedToSend(true);
    setErrors(found);
    setSendError(null);
    setOutcome(null);
    if (Object.keys(found).length > 0) return;
    register.mutate(
      {
        firstName: clean.firstName.trim(),
        age: parseAge(clean.age)!,
        email: clean.email.trim(),
        citySlug: clean.citySlug,
        consentTerms: clean.consentTerms,
        consentLaunch: clean.consentLaunch,
        consentSms: clean.consentSms,
        consentPartners: clean.consentPartners,
        phone: clean.phone.trim() || undefined,
        code: source,
        website: trap,
      },
      { onSuccess: setOutcome, onError: setSendError },
    );
  };

  const leave = () => {
    if (navigation?.goBack) navigation.goBack();
    else navigation?.navigate?.('Auth');
  };

  // 1. Where does this page come from?
  let body: React.ReactNode;
  let steps: { label: string; state: StepState }[];
  const inForm = badLink ? withoutCode : code === null || scanned !== null || withoutCode;

  if (outcome && outcome !== 'rate_limited') {
    steps = [
      ...(source ? [{ label: 'Scanne', state: 'done' as const }] : []),
      { label: 'Inscris-toi', state: 'done' },
      { label: 'Rejoins', state: 'current' },
    ];
    body = (
      <Done
        outcome={outcome}
        email={form.email.trim()}
        cityName={place.name}
        venueName={scanned?.venueName ?? null}
      />
    );
  } else if (!inForm) {
    steps = [
      { label: 'Scanne', state: 'current' },
      { label: 'Inscris-toi', state: 'todo' },
      { label: 'Rejoins', state: 'todo' },
    ];
    if (badLink) {
      body = (
        <EmptyState
          icon='?'
          title='Ce lien n’est pas un QR TÉCAP'
          body='Le code est incomplet ou abîmé. Tu peux quand même te préinscrire.'
          action={{ label: 'Me préinscrire', onPress: () => setWithoutCode(true) }}
        />
      );
    } else if (scan.isPending || scan.isFetching) {
      body = <LoadingState label='On vérifie ton QR code…' />;
    } else if (scan.isError) {
      body = (
        <ErrorState
          error={scan.error}
          title='QR code illisible pour le moment'
          onRetry={() => void scan.refetch()}
        />
      );
    } else {
      body = (
        <EmptyState
          icon='✕'
          title='Ce QR code n’est plus actif'
          body='Il a été remplacé ou mis en pause. Tu peux quand même te préinscrire, sans lieu d’origine.'
          action={{ label: 'Me préinscrire', onPress: () => setWithoutCode(true) }}
        />
      );
    }
  } else {
    steps = [
      ...(source ? [{ label: 'Scanne', state: 'done' as const }] : []),
      { label: 'Inscris-toi', state: 'current' },
      { label: 'Rejoins', state: 'todo' },
    ];
    body = (
      <>
        {scanned ? (
          <Card tone='pink' highlighted testID='scan-card'>
            <Text style={styles.eyebrow}>TU AS SCANNÉ</Text>
            <Text style={styles.venue}>{scanned.venueName ?? 'un QR TÉCAP'}</Text>
            <Text style={styles.copy}>
              {scanned.cityName} · rejoins la préinscription, ça prend moins d’une minute.
            </Text>
          </Card>
        ) : (
          <Text style={styles.copy}>
            Rencontres, sorties et soirées, au rythme de ta ville. Moins d’une minute.
          </Text>
        )}
        {!scanned ? (
          <View style={styles.zones} accessibilityRole='radiogroup'>
            {PILOT_ZONES.map((zone) => (
              <Pill
                key={zone.slug}
                label={zone.name}
                role='radio'
                selected={zone.slug === place.slug}
                onPress={() => setZoneSlug(zone.slug)}
              />
            ))}
          </View>
        ) : null}
        <Card>
          <TextField
            label='Ton prénom'
            value={form.firstName}
            onChangeText={(text) => set('firstName', text)}
            error={errors.firstName}
            autoComplete='given-name'
            textContentType='givenName'
            autoCapitalize='words'
            maxLength={40}
            returnKeyType='next'
            onSubmitEditing={() => ageRef.current?.focus()}
          />
          <TextField
            ref={ageRef}
            label='Ton âge'
            value={form.age}
            onChangeText={(text) => set('age', text.replace(/\D/g, '').slice(0, 3))}
            error={errors.age}
            keyboardType='number-pad'
            maxLength={3}
            hint='TÉCAP est réservé aux 18 ans et plus.'
            returnKeyType='next'
            onSubmitEditing={() => emailRef.current?.focus()}
          />
          <TextField
            ref={emailRef}
            label='Ton email'
            value={form.email}
            onChangeText={(text) => set('email', text)}
            error={errors.email}
            keyboardType='email-address'
            autoCapitalize='none'
            autoComplete='email'
            textContentType='emailAddress'
            placeholder='ton@email.fr'
            returnKeyType='done'
          />
          <ConsentRow
            testID='consent-terms'
            checked={form.consentTerms}
            onToggle={() => set('consentTerms', !form.consentTerms)}
            error={errors.terms}
          >
            J’ai 18 ans ou plus et j’accepte les <Legal kind='terms' /> et la{' '}
            <Legal kind='privacy' />.
          </ConsentRow>
          <ConsentRow
            testID='consent-launch'
            checked={form.consentLaunch}
            onToggle={() => set('consentLaunch', !form.consentLaunch)}
          >
            <Text style={styles.optionalTag}>Facultatif · </Text>
            Préviens-moi par email quand TÉCAP ouvre à {place.name}.
          </ConsentRow>
          <Pressable
            onPress={() => setMoreOpen((open) => !open)}
            accessibilityRole='button'
            accessibilityState={{ expanded: moreOpen }}
            style={styles.more}
          >
            <Text style={styles.moreText}>
              {moreOpen ? '− Moins d’options' : '+ Téléphone et autres préférences (facultatif)'}
            </Text>
          </Pressable>
          {moreOpen ? (
            <View style={styles.moreBox}>
              <TextField
                label='Ton téléphone'
                optional
                value={form.phone}
                onChangeText={(text) => set('phone', text)}
                error={errors.phone}
                keyboardType='phone-pad'
                autoComplete='tel'
                textContentType='telephoneNumber'
                placeholder='06 12 34 56 78'
              />
              {form.phone.trim() !== '' ? (
                <ConsentRow
                  testID='consent-sms'
                  checked={form.consentSms}
                  onToggle={() => set('consentSms', !form.consentSms)}
                >
                  <Text style={styles.optionalTag}>Facultatif · </Text>
                  J’accepte de recevoir des SMS de TÉCAP. Réponds STOP à un SMS pour ne plus en
                  recevoir.
                </ConsentRow>
              ) : null}
              <ConsentRow
                testID='consent-partners'
                checked={form.consentPartners}
                onToggle={() => set('consentPartners', !form.consentPartners)}
              >
                <Text style={styles.optionalTag}>Facultatif · </Text>
                J’accepte de recevoir des offres des lieux partenaires de TÉCAP.
              </ConsentRow>
            </View>
          ) : null}
          {/* Honeypot: invisible to people and to screen readers. A robot fills it in. */}
          <TextInput
            value={trap}
            onChangeText={setTrap}
            accessibilityElementsHidden
            importantForAccessibility='no-hide-descendants'
            importantForAutofill='no'
            autoComplete='off'
            tabIndex={-1}
            style={styles.trap}
            testID='website-trap'
          />
          {outcome === 'rate_limited' ? (
            <Text style={styles.error} accessibilityRole='alert'>
              Beaucoup d’inscriptions viennent d’arriver depuis ce réseau. Patiente un moment puis
              réessaie ; ce que tu as saisi est conservé.
            </Text>
          ) : null}
          {sendError ? (
            <Text style={styles.error} accessibilityRole='alert'>
              {describeError(sendError).message} Ce que tu as saisi est conservé.
            </Text>
          ) : null}
          {triedToSend && Object.keys(errors).length > 0 ? (
            <Text style={styles.error} accessibilityLiveRegion='polite'>
              {Object.keys(errors).length === 1
                ? 'Il reste un champ à corriger.'
                : `Il reste ${Object.keys(errors).length} champs à corriger.`}
            </Text>
          ) : null}
          <PrimaryButton
            label='Je me préinscris'
            busyLabel='Envoi…'
            busy={register.isPending}
            onPress={send}
            testID='submit'
          />
          <Text style={styles.finePrint}>
            Ton prénom, ton âge et ton email servent à ta préinscription. Chaque choix ci-dessus est
            séparé, décoché au départ, et tu peux demander la suppression de tes données à tout
            moment. Aucune position GPS.
          </Text>
        </Card>
      </>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps='handled'
      testID='preregister-page'
    >
      <View style={styles.column}>
        <View style={styles.top}>
          <BrandLogo size='medium' />
          <Text style={styles.kicker}>
            PRÉINSCRIPTION · {place.name.toLocaleUpperCase('fr-FR')}
          </Text>
        </View>
        {!isBackendEnabled ? (
          <Card testID='demo-notice'>
            <Text style={styles.noticeTitle}>Aperçu démo</Text>
            <Text style={styles.copy}>
              Rien n’est enregistré ni envoyé : le serveur TÉCAP n’est pas activé dans cette
              version.
            </Text>
          </Card>
        ) : null}
        <Stepper steps={steps} />
        {body}
        {!outcome ? <SecondaryButton label='Retour' onPress={leave} /> : null}
      </View>
    </ScrollView>
  );
}

function Legal({ kind }: { kind: 'terms' | 'privacy' }) {
  const label = kind === 'terms' ? 'conditions d’utilisation' : 'politique de confidentialité';
  const url = legalLinks[kind];
  if (!url) return <Text>{label}</Text>;
  return (
    <Text
      style={styles.link}
      accessibilityRole='link'
      onPress={() => {
        void Linking.openURL(url);
      }}
    >
      {label}
    </Text>
  );
}

/** Step 3. Says exactly what happened, and what is still missing. */
function Done({
  outcome,
  email,
  cityName,
  venueName,
}: {
  outcome: RegistrationOutcome;
  email: string;
  cityName: string;
  venueName: string | null;
}) {
  if (outcome === 'already_registered') {
    return (
      <Card tone='gold' testID='done-already'>
        <Text style={styles.noticeTitle}>Tu es déjà préinscrit·e</Text>
        <Text style={styles.copy}>
          Cette adresse ou ce numéro est déjà sur la liste. Rien à refaire : ta première
          préinscription est conservée telle quelle.
        </Text>
      </Card>
    );
  }
  return (
    <View style={styles.doneBox} testID='done-created'>
      <Card tone='pink' highlighted>
        <Text style={styles.eyebrow}>REJOINS</Text>
        <Text style={styles.venue}>Plus qu’une étape.</Text>
        <Text style={styles.copy}>
          {!isBackendEnabled
            ? 'Aperçu : rien n’a été enregistré. Dans la vraie version, ta préinscription ne compte qu’une fois ton adresse email confirmée.'
            : confirmationMailMode === 'live'
              ? `On vient d’envoyer un email à ${email}. Ouvre-le et touche le lien pour confirmer ton adresse : ta préinscription ne compte qu’après.`
              : 'Ta préinscription est enregistrée, mais elle ne compte qu’une fois ton adresse email confirmée.'}
        </Text>
        {isBackendEnabled && venueName ? (
          <Text style={styles.copy}>Merci d’avoir scanné chez {venueName}.</Text>
        ) : null}
        {isBackendEnabled ? (
          <Text style={styles.copy}>On te dit quand TÉCAP s’allume à {cityName}.</Text>
        ) : null}
      </Card>
      {isBackendEnabled && confirmationMailMode === 'simulated' ? (
        <Card testID='mail-simulated'>
          <Text style={styles.noticeTitle}>Email : mode simulé</Text>
          <Text style={styles.copy}>
            L’envoi des emails n’est pas encore branché : aucun email de confirmation n’a été
            envoyé.
          </Text>
        </Card>
      ) : null}
      <InstallCard testID='install-card-done' />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, backgroundColor: colors.canvas, padding: spacing.lg, paddingBottom: 48 },
  column: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.md },
  top: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.md },
  kicker: { ...typography.eyebrow, color: colors.gold },
  eyebrow: { ...typography.eyebrow, color: colors.gold },
  venue: { ...typography.title, color: colors.text },
  copy: { ...typography.body, color: colors.mutedStrong },
  zones: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  noticeTitle: { ...typography.cardTitle, color: colors.text },
  optionalTag: { color: colors.muted },
  more: { minHeight: 44, justifyContent: 'center' },
  moreText: { ...typography.bodySmall, color: colors.pinkLight, fontWeight: '700' },
  moreBox: { gap: spacing.sm },
  trap: { position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 },
  error: { ...typography.bodySmall, color: colors.danger },
  link: { color: colors.pinkLight, textDecorationLine: 'underline' },
  finePrint: { ...typography.caption, color: colors.muted },
  doneBox: { gap: spacing.md },
});
