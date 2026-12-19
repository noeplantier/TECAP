import type { MemberRole, OfferKind, Tables, VenuePlan } from '@tecap/supabase-types';
import { db, requireUserId } from './client';
import { PhotoUploadError } from './photos';
import { VENUE_LIMITS, type VenueDraft } from '../lib/pro';

/**
 * TÉCAP PRO. Every rule that protects a venue (a partner edits only their own venue, never its
 * plan or publication) is enforced by the database; the client only keeps the screens honest.
 */
export const VENUE_PHOTO_BUCKET = 'venue-photos';
export const MAX_VENUE_PHOTO_BYTES = 5 * 1024 * 1024;
const VENUE_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type Venue = Tables<'venues'>;
export type VenueEvent = Tables<'events'>;
export type VenueOffer = Tables<'offers'>;
/** The venue, with the caller's role in it (absent means owner: staff is the restricted case). */
export type PartnerVenue = Venue & { member_role?: MemberRole };

export function venuePhotoUrl(path: string): string {
  return db().storage.from(VENUE_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** The venue the signed-in partner belongs to, or null (a regular user has none). */
export async function fetchMyVenue(): Promise<PartnerVenue | null> {
  const userId = await requireUserId();
  const { data: membership, error: memberError } = await db()
    .from('venue_members')
    .select('venue_id, role')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();
  if (memberError) throw memberError;
  if (!membership) return null;
  const { data, error } = await db()
    .from('venues')
    .select('*')
    .eq('id', membership.venue_id)
    .maybeSingle();
  if (error) throw error;
  return data ? { ...data, member_role: membership.role } : null;
}

export async function updateVenue(venueId: string, draft: VenueDraft): Promise<Venue> {
  const { data, error } = await db()
    .from('venues')
    .update({
      name: draft.name.trim(),
      description: draft.description.trim(),
      address: draft.address.trim(),
      hours: draft.hours.trim(),
      vibe: draft.vibe.trim(),
      category: draft.category,
      phone: draft.phone.trim(),
      website: draft.website.trim(),
      practical_info: draft.practicalInfo.trim(),
      latitude: draft.latitude,
      longitude: draft.longitude,
    })
    .eq('id', venueId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function addVenuePhoto(
  venue: Pick<Venue, 'id' | 'photo_paths'>,
  input: { uri: string; mimeType?: string | null },
): Promise<Venue> {
  if (venue.photo_paths.length >= VENUE_LIMITS.photos)
    throw new PhotoUploadError(
      `${VENUE_LIMITS.photos} photos au maximum. Supprime-en une d’abord.`,
    );
  const response = await fetch(input.uri);
  if (!response.ok) throw new PhotoUploadError('Cette image n’a pas pu être ouverte.');
  const blob = await response.blob();
  if (blob.size > MAX_VENUE_PHOTO_BYTES)
    throw new PhotoUploadError('Choisis une image de moins de 5 Mo.');
  const contentType = (input.mimeType ?? blob.type ?? 'image/jpeg').toLowerCase();
  if (!VENUE_PHOTO_TYPES.has(contentType))
    throw new PhotoUploadError('Formats acceptés : JPG, PNG ou WebP.');
  const extension =
    contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${venue.id}/photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extension}`;
  const { error: uploadError } = await db()
    .storage.from(VENUE_PHOTO_BUCKET)
    .upload(path, blob, { cacheControl: '3600', contentType, upsert: false });
  if (uploadError) throw uploadError;
  const { data, error } = await db()
    .from('venues')
    .update({ photo_paths: [...venue.photo_paths, path] })
    .eq('id', venue.id)
    .select('*')
    .single();
  if (error) {
    // Never leave an upload behind that no venue points at.
    await db()
      .storage.from(VENUE_PHOTO_BUCKET)
      .remove([path])
      .catch(() => undefined);
    throw error;
  }
  return data;
}

async function uploadVenueImage(
  venueId: string,
  prefix: string,
  input: { uri: string; mimeType?: string | null },
): Promise<string> {
  const response = await fetch(input.uri);
  if (!response.ok) throw new PhotoUploadError('Cette image n’a pas pu être ouverte.');
  const blob = await response.blob();
  if (blob.size > MAX_VENUE_PHOTO_BYTES)
    throw new PhotoUploadError('Choisis une image de moins de 5 Mo.');
  const contentType = (input.mimeType ?? blob.type ?? 'image/jpeg').toLowerCase();
  if (!VENUE_PHOTO_TYPES.has(contentType))
    throw new PhotoUploadError('Formats acceptés : JPG, PNG ou WebP.');
  const extension =
    contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${venueId}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extension}`;
  const { error } = await db()
    .storage.from(VENUE_PHOTO_BUCKET)
    .upload(path, blob, { cacheControl: '3600', contentType, upsert: false });
  if (error) throw error;
  return path;
}

/** Replaces the logo. The previous file is removed only once the venue points at the new one. */
export async function setVenueLogo(
  venue: Pick<Venue, 'id' | 'logo_path'>,
  input: { uri: string; mimeType?: string | null },
): Promise<Venue> {
  const path = await uploadVenueImage(venue.id, 'logo', input);
  const { data, error } = await db()
    .from('venues')
    .update({ logo_path: path })
    .eq('id', venue.id)
    .select('*')
    .single();
  if (error) {
    await db()
      .storage.from(VENUE_PHOTO_BUCKET)
      .remove([path])
      .catch(() => undefined);
    throw error;
  }
  if (venue.logo_path) {
    await db()
      .storage.from(VENUE_PHOTO_BUCKET)
      .remove([venue.logo_path])
      .catch(() => undefined);
  }
  return data;
}

export async function removeVenueLogo(venue: Pick<Venue, 'id' | 'logo_path'>): Promise<Venue> {
  const { data, error } = await db()
    .from('venues')
    .update({ logo_path: null })
    .eq('id', venue.id)
    .select('*')
    .single();
  if (error) throw error;
  if (venue.logo_path) {
    await db()
      .storage.from(VENUE_PHOTO_BUCKET)
      .remove([venue.logo_path])
      .catch(() => undefined);
  }
  return data;
}

export async function removeVenuePhoto(
  venue: Pick<Venue, 'id' | 'photo_paths'>,
  path: string,
): Promise<Venue> {
  const { data, error } = await db()
    .from('venues')
    .update({ photo_paths: venue.photo_paths.filter((item) => item !== path) })
    .eq('id', venue.id)
    .select('*')
    .single();
  if (error) throw error;
  await db()
    .storage.from(VENUE_PHOTO_BUCKET)
    .remove([path])
    .catch(() => undefined);
  return data;
}

// --- Events ---------------------------------------------------------------------------------

export async function fetchVenueEvents(venueId: string): Promise<VenueEvent[]> {
  const { data, error } = await db()
    .from('events')
    .select('*')
    .eq('venue_id', venueId)
    .order('starts_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export type EventInput = {
  id?: string;
  name: string;
  description: string;
  info: string;
  startsAt: string;
  endsAt: string;
  published: boolean;
};

/** Name and city are filled in by the database from the venue, whatever is sent here. */
export async function saveVenueEvent(venueId: string, input: EventInput): Promise<VenueEvent> {
  const fields = {
    name: input.name,
    description: input.description,
    info: input.info,
    starts_at: input.startsAt,
    ends_at: input.endsAt,
    is_published: input.published,
  };
  if (input.id) {
    const { data, error } = await db()
      .from('events')
      .update(fields)
      .eq('id', input.id)
      .eq('venue_id', venueId)
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await db()
    .from('events')
    .insert({ ...fields, venue_id: venueId, city: '', venue: '', cover_path: null })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteVenueEvent(venueId: string, eventId: string): Promise<void> {
  const { error } = await db().from('events').delete().eq('id', eventId).eq('venue_id', venueId);
  if (error) throw error;
}

// --- Exclusive offers -----------------------------------------------------------------------

export async function fetchVenueOffers(venueId: string): Promise<VenueOffer[]> {
  const { data, error } = await db()
    .from('offers')
    .select('*')
    .eq('venue_id', venueId)
    .order('valid_until', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export type OfferInput = {
  id?: string;
  title: string;
  description: string;
  validUntil: string;
  kind: OfferKind;
  eventId: string | null;
  published: boolean;
};

export async function saveVenueOffer(venueId: string, input: OfferInput): Promise<VenueOffer> {
  const fields = {
    title: input.title,
    description: input.description,
    valid_until: input.validUntil,
    kind: input.kind,
    event_id: input.eventId,
    is_published: input.published,
  };
  if (input.id) {
    const { data, error } = await db()
      .from('offers')
      .update(fields)
      .eq('id', input.id)
      .eq('venue_id', venueId)
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await db()
    .from('offers')
    .insert({ ...fields, venue_id: venueId })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteVenueOffer(venueId: string, offerId: string): Promise<void> {
  const { error } = await db().from('offers').delete().eq('id', offerId).eq('venue_id', venueId);
  if (error) throw error;
}

// --- Interest ---------------------------------------------------------------------------------

/** Totals per event ("Ça m'intéresse" / "J'y vais"). No identity: indications, not attendance. */
export type EventInterestTotals = {
  eventId: string;
  eventName: string;
  startsAt: string;
  interested: number;
  going: number;
};

export async function fetchEventInterest(venueId: string): Promise<EventInterestTotals[]> {
  const { data, error } = await db().rpc('get_event_interest_summary', { p_venue: venueId });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    eventId: row.event_id,
    eventName: row.event_name,
    startsAt: row.starts_at,
    interested: Number(row.interested),
    going: Number(row.going),
  }));
}

// --- What users see ---------------------------------------------------------------------------

export type PartnerFeedItem = {
  kind: 'event' | 'offer';
  id: string;
  title: string;
  description: string;
  venueId: string;
  venueName: string;
  /** Start of the event, or end of validity of the offer (ISO). */
  when: string;
  promoted: boolean;
  photoUrl?: string;
};

export type PartnerFeed = { events: PartnerFeedItem[]; offers: PartnerFeedItem[] };

type RawItem = Record<string, unknown>;
const text = (value: unknown) => (typeof value === 'string' ? value : '');

function parseItems(value: unknown, kind: 'event' | 'offer'): PartnerFeedItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const item = entry as RawItem;
    const id = text(item.id);
    if (!id) return [];
    const photoPath = text(item.photoPath);
    return [
      {
        kind,
        id,
        title: text(kind === 'event' ? item.name : item.title),
        description: text(item.description),
        venueId: text(item.venueId),
        venueName: text(item.venueName),
        when: text(kind === 'event' ? item.startsAt : item.validUntil),
        promoted: item.promoted === true,
        photoUrl: photoPath ? venuePhotoUrl(photoPath) : undefined,
      },
    ];
  });
}

/** Upcoming events and active offers of published partner venues of a city. No user data. */
export async function fetchPartnerFeed(citySlug: string): Promise<PartnerFeed> {
  const { data, error } = await db().rpc('get_partner_feed', { p_city_slug: citySlug });
  if (error) throw error;
  const raw = (data ?? {}) as { events?: unknown; offers?: unknown };
  return { events: parseItems(raw.events, 'event'), offers: parseItems(raw.offers, 'offer') };
}

export type { VenuePlan };
