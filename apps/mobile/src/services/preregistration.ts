import { db } from './client';

/** What a scan tells the page: which venue and city the printed code belongs to. */
export type ScanResult =
  { valid: true; venueName: string | null; citySlug: string; cityName: string } | { valid: false };

export type RegistrationOutcome = 'created' | 'already_registered' | 'rate_limited';
export type ConfirmationOutcome = 'confirmed' | 'invalid' | 'expired';

export type PreregistrationInput = {
  firstName: string;
  age: number;
  email: string;
  citySlug: string;
  consentTerms: boolean;
  consentLaunch: boolean;
  consentSms: boolean;
  consentPartners: boolean;
  phone?: string;
  /** The code of the QR the person came from; the source of the sign-up. */
  code?: string;
  /** Honeypot: people never see it, so anything in it means a robot. */
  website?: string;
};

function asRecord(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Réponse ${what} invalide.`);
  }
  return value as Record<string, unknown>;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], what: string): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value))
    return value as T;
  throw new Error(`Réponse ${what} invalide.`);
}

/** Records the scan (counted once per visitor and venue for ten minutes) and names the venue. */
export async function recordQrScan(code: string, visit: string): Promise<ScanResult> {
  const { data, error } = await db().rpc('record_qr_scan', { p_code: code, p_visit: visit });
  if (error) throw error;
  const result = asRecord(data, 'scan');
  if (result.valid !== true) return { valid: false };
  return {
    valid: true,
    venueName: typeof result.venueName === 'string' ? result.venueName : null,
    citySlug: String(result.citySlug ?? ''),
    cityName: String(result.cityName ?? ''),
  };
}

export async function registerPreregistration(
  input: PreregistrationInput,
): Promise<RegistrationOutcome> {
  const { data, error } = await db().rpc('register_preregistration', {
    p_first_name: input.firstName,
    p_age: input.age,
    p_email: input.email,
    p_city_slug: input.citySlug,
    p_consent_terms: input.consentTerms,
    p_consent_launch: input.consentLaunch,
    p_consent_sms: input.consentSms,
    p_consent_partners: input.consentPartners,
    p_phone: input.phone || undefined,
    p_code: input.code || undefined,
    p_website: input.website || undefined,
  });
  if (error) throw error;
  return oneOf(
    asRecord(data, 'préinscription').status,
    ['created', 'already_registered', 'rate_limited'] as const,
    'préinscription',
  );
}

/** Confirms the e-mail address with the single-use token of the confirmation link. */
export async function confirmPreregistration(token: string): Promise<ConfirmationOutcome> {
  const { data, error } = await db().rpc('confirm_preregistration', { p_token: token });
  if (error) throw error;
  return oneOf(
    asRecord(data, 'confirmation').status,
    ['confirmed', 'invalid', 'expired'] as const,
    'confirmation',
  );
}
