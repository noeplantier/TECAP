import type { OfferKind, VenueCategory, VenuePlan } from '@tecap/supabase-types';

/**
 * TÉCAP PRO plans. Labels and feature lists only, copied from the partner brochure: no price, no
 * payment, and nothing in the app is gated by a plan (that needs an explicit decision).
 */
export const PLAN_INFO: Record<VenuePlan, { label: string; tagline: string; features: string[] }> =
  {
    launch: {
      label: 'Partenaire Lancement',
      tagline: 'Offre découverte',
      features: [
        'Fiche établissement',
        'Mise en avant au lancement',
        'Publication d’événements',
        'Offre exclusive aux utilisateurs',
      ],
    },
    premium: {
      label: 'Partenaire Premium',
      tagline: 'Visibilité renforcée',
      features: [
        'Mise en avant prioritaire',
        'Promotions ciblées',
        'Création d’événements',
        'Campagnes dédiées',
      ],
    },
    evenings: {
      label: 'Partenaire Soirées',
      tagline: 'Pour vos temps forts',
      features: [
        'Promotion de vos soirées',
        'Communication ciblée',
        'Mise en avant événementielle',
        'Animations / opérations spéciales',
      ],
    },
  };

export function planLabel(plan: VenuePlan | null | undefined): string | null {
  return plan ? PLAN_INFO[plan].label : null;
}

export const VENUE_LIMITS = {
  name: 80,
  description: 1000,
  address: 200,
  hours: 400,
  vibe: 80,
  photos: 6,
  eventName: 120,
  eventDescription: 1000,
  offerTitle: 80,
  offerDescription: 400,
  phone: 30,
  website: 200,
  practicalInfo: 400,
  eventInfo: 400,
} as const;

export const CATEGORIES: readonly { key: VenueCategory; label: string }[] = [
  { key: 'bar', label: 'Bar' },
  { key: 'pub', label: 'Pub' },
  { key: 'club', label: 'Club' },
  { key: 'restaurant', label: 'Restaurant festif' },
  { key: 'festival', label: 'Festival' },
  { key: 'organizer', label: 'Organisateur' },
  { key: 'other', label: 'Autre' },
];

export function categoryLabel(category: VenueCategory | null | undefined): string | null {
  return category ? (CATEGORIES.find((item) => item.key === category)?.label ?? null) : null;
}

export const OFFER_KINDS: readonly { key: OfferKind; label: string }[] = [
  { key: 'happy_hour', label: 'Happy hour' },
  { key: 'student', label: 'Étudiants' },
  { key: 'free_entry', label: 'Entrée gratuite' },
  { key: 'event', label: 'Offre événement' },
  { key: 'other', label: 'Autre offre' },
];

export function offerKindLabel(kind: OfferKind | null | undefined): string {
  return OFFER_KINDS.find((item) => item.key === kind)?.label ?? 'Offre';
}

/** A link the app may open: http or https only, no spaces. */
export function isHttpUrl(value: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(value.trim());
}

export type VenueDraft = {
  name: string;
  description: string;
  address: string;
  hours: string;
  vibe: string;
  category: VenueCategory | null;
  phone: string;
  website: string;
  practicalInfo: string;
  /** Both or neither. A venue is a public place, so its position is public too. */
  latitude: number | null;
  longitude: number | null;
};

/** French message for the first problem, or null when the venue sheet can be saved. */
export function validateVenue(draft: VenueDraft): string | null {
  const name = draft.name.trim();
  if (name.length < 2) return 'Le nom doit faire au moins 2 caractères.';
  if (name.length > VENUE_LIMITS.name)
    return `Le nom fait ${VENUE_LIMITS.name} caractères au maximum.`;
  if (draft.description.length > VENUE_LIMITS.description)
    return `La description fait ${VENUE_LIMITS.description} caractères au maximum.`;
  if (draft.address.length > VENUE_LIMITS.address)
    return `L’adresse fait ${VENUE_LIMITS.address} caractères au maximum.`;
  if (draft.hours.length > VENUE_LIMITS.hours)
    return `Les horaires font ${VENUE_LIMITS.hours} caractères au maximum.`;
  if (draft.vibe.length > VENUE_LIMITS.vibe)
    return `L’ambiance fait ${VENUE_LIMITS.vibe} caractères au maximum.`;
  if (draft.phone.length > VENUE_LIMITS.phone)
    return `Le téléphone fait ${VENUE_LIMITS.phone} caractères au maximum.`;
  if (draft.website.trim() && !isHttpUrl(draft.website))
    return 'Le site doit commencer par http:// ou https://.';
  if (draft.website.length > VENUE_LIMITS.website)
    return `Le site fait ${VENUE_LIMITS.website} caractères au maximum.`;
  if (draft.practicalInfo.length > VENUE_LIMITS.practicalInfo)
    return `Les infos pratiques font ${VENUE_LIMITS.practicalInfo} caractères au maximum.`;
  if ((draft.latitude === null) !== (draft.longitude === null))
    return 'La position est incomplète : retire-la ou replace-la.';
  return null;
}

/** "25/12/2026" → Date at local midnight, or null when the text is not a real calendar date. */
export function parseFrenchDate(text: string): Date | null {
  const match = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(text);
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
}

/** "21:30" or "21h30" → minutes since midnight, or null. */
export function parseClock(text: string): number | null {
  const match = /^\s*(\d{1,2})\s*[:hH]\s*(\d{2})?\s*$/.exec(text);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = match[2] === undefined ? 0 : Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

export type EventDraft = {
  name: string;
  description: string;
  date: string;
  start: string;
  end: string;
  info: string;
  published: boolean;
};

export type ParsedEvent =
  | { ok: true; name: string; description: string; info: string; startsAt: string; endsAt: string }
  | { ok: false; error: string };

/**
 * Turns the form fields into the two instants. An end time earlier than the start means the
 * party ends after midnight, so it lands on the next day.
 */
export function parseEventDraft(draft: EventDraft): ParsedEvent {
  const name = draft.name.trim();
  if (name.length < 2)
    return { ok: false, error: 'Donne un nom à l’événement (2 caractères minimum).' };
  if (name.length > VENUE_LIMITS.eventName)
    return { ok: false, error: `Le nom fait ${VENUE_LIMITS.eventName} caractères au maximum.` };
  if (draft.description.length > VENUE_LIMITS.eventDescription)
    return {
      ok: false,
      error: `La description fait ${VENUE_LIMITS.eventDescription} caractères au maximum.`,
    };
  if (draft.info.length > VENUE_LIMITS.eventInfo)
    return { ok: false, error: `Les infos font ${VENUE_LIMITS.eventInfo} caractères au maximum.` };
  const day = parseFrenchDate(draft.date);
  if (!day) return { ok: false, error: 'Date invalide. Format attendu : JJ/MM/AAAA.' };
  const start = parseClock(draft.start);
  const end = parseClock(draft.end);
  if (start === null) return { ok: false, error: 'Heure de début invalide. Exemple : 21:00.' };
  if (end === null) return { ok: false, error: 'Heure de fin invalide. Exemple : 02:00.' };
  const startsAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, start);
  const endsAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, end);
  if (endsAt <= startsAt) endsAt.setDate(endsAt.getDate() + 1);
  return {
    ok: true,
    name,
    description: draft.description.trim(),
    info: draft.info.trim(),
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
  };
}

export type OfferDraft = {
  title: string;
  description: string;
  until: string;
  kind: OfferKind;
  /** An event of the same venue, for an "event" offer. */
  eventId: string | null;
  published: boolean;
};

export type ParsedOffer =
  | {
      ok: true;
      title: string;
      description: string;
      validUntil: string;
      kind: OfferKind;
      eventId: string | null;
    }
  | { ok: false; error: string };

/** An offer is valid until the end of the chosen day. */
export function parseOfferDraft(draft: OfferDraft, now: Date = new Date()): ParsedOffer {
  const title = draft.title.trim();
  if (title.length < 3) return { ok: false, error: 'Le titre doit faire au moins 3 caractères.' };
  if (title.length > VENUE_LIMITS.offerTitle)
    return { ok: false, error: `Le titre fait ${VENUE_LIMITS.offerTitle} caractères au maximum.` };
  if (draft.description.length > VENUE_LIMITS.offerDescription)
    return {
      ok: false,
      error: `La description fait ${VENUE_LIMITS.offerDescription} caractères au maximum.`,
    };
  if (draft.kind === 'event' && !draft.eventId)
    return { ok: false, error: 'Choisis l’événement concerné par cette offre.' };
  const day = parseFrenchDate(draft.until);
  if (!day) return { ok: false, error: 'Date de fin invalide. Format attendu : JJ/MM/AAAA.' };
  const validUntil = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59);
  if (validUntil <= now) return { ok: false, error: 'La date de fin doit être dans le futur.' };
  return {
    ok: true,
    title,
    description: draft.description.trim(),
    validUntil: validUntil.toISOString(),
    kind: draft.kind,
    eventId: draft.kind === 'event' ? draft.eventId : null,
  };
}

const pad = (value: number) => String(value).padStart(2, '0');
export const formatFrenchDate = (date: Date) =>
  `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
export const formatClockText = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** "ven. 4 déc. · 21:00" for a list row. */
export function formatEventWhen(startsAtIso: string): string {
  const date = new Date(startsAtIso);
  return `${date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatClockText(date)}`;
}

/** What a venue sheet still lacks to be found and recognised. Lines for the partner, not rules. */
export function missingSheetParts(venue: {
  category?: string | null;
  latitude?: number | null;
  logo_path?: string | null;
  photo_paths?: string[];
}): string[] {
  const lines: string[] = [];
  if (!venue.category) lines.push('Choisis une catégorie : elle sert aux filtres de l’agenda.');
  if (venue.latitude === null || venue.latitude === undefined)
    lines.push('Place ton repère : sans lui, ton lieu n’apparaît pas sur la carte.');
  if (!venue.photo_paths?.length) lines.push('Ajoute au moins une photo.');
  if (!venue.logo_path) lines.push('Ajoute ton logo.');
  return lines;
}

/** A public map page centred on a venue's pin. */
export function directionsUrl(latitude: number, longitude: number): string {
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=18/${latitude}/${longitude}`;
}

/**
 * "48.5142, -2.7658" (as a map application copies it) → a position, or null when the text is not
 * two numbers inside the range of the globe.
 */
export function parseCoordinates(text: string): { latitude: number; longitude: number } | null {
  const match = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
  if (!match) return null;
  const latitude = Math.round(Number(match[1]) * 1e6) / 1e6;
  const longitude = Math.round(Number(match[2]) * 1e6) / 1e6;
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

/** Moves a pin by a few metres: north and east are positive. */
export function nudgePosition(
  position: { latitude: number; longitude: number },
  north: number,
  east: number,
): { latitude: number; longitude: number } {
  const metresPerDegree = 111_320;
  const latitude = position.latitude + north / metresPerDegree;
  const longitude =
    position.longitude + east / (metresPerDegree * Math.cos((position.latitude * Math.PI) / 180));
  return {
    latitude: Math.round(latitude * 1e6) / 1e6,
    longitude: Math.round(longitude * 1e6) / 1e6,
  };
}
