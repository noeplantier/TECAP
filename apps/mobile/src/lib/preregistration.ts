/**
 * Pre-registration by QR code: what the form accepts, and the small facts around it.
 * The server checks everything again (register_preregistration); this only lets the person fix
 * a mistake before sending, with a clear message under the field.
 */

export const MIN_AGE = 18;
export const MAX_AGE = 120;

export type PreregistrationValues = {
  firstName: string;
  age: string;
  email: string;
  phone: string;
  citySlug: string;
  consentTerms: boolean;
  consentLaunch: boolean;
  consentSms: boolean;
  consentPartners: boolean;
};

export type PreregistrationField = 'firstName' | 'age' | 'email' | 'phone' | 'city' | 'terms';
export type PreregistrationErrors = Partial<Record<PreregistrationField, string>>;

export const emptyValues = (citySlug = ''): PreregistrationValues => ({
  firstName: '',
  age: '',
  email: '',
  phone: '',
  citySlug,
  // Nothing is ticked for the person: each consent is theirs to give.
  consentTerms: false,
  consentLaunch: false,
  consentSms: false,
  consentPartners: false,
});

/** Same rule as the database function, so a valid form is never refused for its shape. */
const EMAIL_PATTERN = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function isValidEmail(value: string): boolean {
  const email = value.trim().toLowerCase();
  return email.length <= 160 && EMAIL_PATTERN.test(email);
}

/** True when the text could be a phone number: 8 to 15 digits, with usual separators only. */
export function isValidPhone(value: string): boolean {
  const text = value.trim();
  if (!/^[0-9+().\s-]+$/.test(text)) return false;
  const digits = text.replace(/\D/g, '').length;
  return digits >= 8 && digits <= 15;
}

export function parseAge(value: string): number | null {
  const text = value.trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  return Number(text);
}

export function validatePreregistration(values: PreregistrationValues): PreregistrationErrors {
  const errors: PreregistrationErrors = {};
  const name = values.firstName.trim();
  if (!name) errors.firstName = 'Dis-nous ton prénom.';
  else if (name.length > 40) errors.firstName = 'Ton prénom est trop long (40 caractères au plus).';

  const age = parseAge(values.age);
  if (values.age.trim() === '') errors.age = 'Indique ton âge.';
  else if (age === null || age > MAX_AGE) errors.age = 'Entre ton âge en chiffres, par exemple 24.';
  else if (age < MIN_AGE) errors.age = 'TÉCAP est réservé aux personnes de 18 ans et plus.';

  if (values.email.trim() === '') errors.email = 'Entre ton adresse email.';
  else if (!isValidEmail(values.email)) errors.email = 'Cette adresse email semble incorrecte.';

  if (values.phone.trim() !== '' && !isValidPhone(values.phone)) {
    errors.phone = 'Ce numéro semble incorrect. Exemple : 06 12 34 56 78.';
  }
  if (!values.citySlug) errors.city = 'Choisis ta ville.';
  if (!values.consentTerms) {
    errors.terms = 'Il faut confirmer que tu as 18 ans ou plus et accepter les conditions.';
  }
  return errors;
}

/** Text messages need a number to be sent to; without one, that consent cannot stand. */
export function withConsistentConsents(values: PreregistrationValues): PreregistrationValues {
  return values.phone.trim() === '' && values.consentSms
    ? { ...values, consentSms: false }
    : values;
}

/** A source code is 12 hexadecimal characters; anything else cannot be a printed code. */
export function normalizeCode(value: string | undefined): string | null {
  const code = (value ?? '').trim().toLowerCase();
  return /^[0-9a-f]{12}$/.test(code) ? code : null;
}

/**
 * Confirmation e-mail. Nothing in this app sends e-mail: the token is created and mailed by a
 * server job that does not exist yet, so the mode stays `simulated` and the screens say so.
 * Set EXPO_PUBLIC_CONFIRMATION_MAIL=live only once that job really sends the link.
 */
export type ConfirmationMailMode = 'simulated' | 'live';

export function resolveMailMode(value: string | undefined): ConfirmationMailMode {
  return value === 'live' ? 'live' : 'simulated';
}

export const confirmationMailMode: ConfirmationMailMode = resolveMailMode(
  process.env.EXPO_PUBLIC_CONFIRMATION_MAIL,
);

/** The link the confirmation e-mail carries. The token is single-use and expires server-side. */
export function buildConfirmationLink(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/confirm/${encodeURIComponent(token)}`;
}

/**
 * Where the terms and the privacy policy live. They are texts to be written and published by
 * TÉCAP; until a URL is configured the form names them without a link.
 */
function cleanUrl(value: string | undefined): string | null {
  const url = (value ?? '').trim();
  return /^https:\/\/\S+$/.test(url) ? url : null;
}
export const legalLinks = {
  terms: cleanUrl(process.env.EXPO_PUBLIC_TERMS_URL),
  privacy: cleanUrl(process.env.EXPO_PUBLIC_PRIVACY_URL),
};

/**
 * A random value kept for this browser tab only. It lets the server tell two identical phones
 * on the same Wi-Fi apart; it identifies nobody and is gone when the tab closes.
 */
let memoryVisit: string | null = null;
export function visitId(): string {
  const make = () => {
    const bytes = new Uint8Array(12);
    const webCrypto = (globalThis as { crypto?: Crypto }).crypto;
    if (webCrypto?.getRandomValues) webCrypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  };
  try {
    const storage = (globalThis as { sessionStorage?: Storage }).sessionStorage;
    if (storage) {
      const key = 'tecap.visit';
      const existing = storage.getItem(key);
      if (existing) return existing;
      const created = make();
      storage.setItem(key, created);
      return created;
    }
  } catch {
    // Storage blocked (private mode): fall through to memory.
  }
  memoryVisit ??= make();
  return memoryVisit;
}
