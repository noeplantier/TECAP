import type { EventInterestKind, Tables } from '@tecap/supabase-types';
import type { AgendaEvent } from '../lib/agenda';
import { db, requireUserId } from './client';

type VenueRow = Tables<'venues'>;
type EventRow = Tables<'events'>;
type OfferRow = Tables<'offers'>;

/**
 * What users may see of a partner venue. The plan, the entitlements and the publication flags are
 * deliberately left out: they are not for display.
 */
export type PublicVenue = Pick<
  VenueRow,
  | 'id'
  | 'name'
  | 'city_slug'
  | 'description'
  | 'address'
  | 'hours'
  | 'vibe'
  | 'photo_paths'
  | 'category'
  | 'latitude'
  | 'longitude'
  | 'logo_path'
  | 'phone'
  | 'website'
  | 'practical_info'
>;

export type PublicOffer = Pick<
  OfferRow,
  'id' | 'venue_id' | 'title' | 'description' | 'valid_until' | 'kind' | 'event_id'
>;

function toPublicVenue(row: VenueRow): PublicVenue {
  return {
    id: row.id,
    name: row.name,
    city_slug: row.city_slug,
    description: row.description,
    address: row.address,
    hours: row.hours,
    vibe: row.vibe,
    photo_paths: row.photo_paths,
    category: row.category,
    latitude: row.latitude,
    longitude: row.longitude,
    logo_path: row.logo_path,
    phone: row.phone,
    website: row.website,
    practical_info: row.practical_info,
  };
}

function toAgendaEvent(
  row: EventRow,
  venues: ReadonlyMap<string, PublicVenue>,
): AgendaEvent | null {
  if (!row.venue_id) return null;
  const venue = venues.get(row.venue_id);
  if (!venue) return null;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    info: row.info,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    venueId: venue.id,
    venueName: venue.name,
    category: venue.category,
  };
}

/** Published venues of a city. Real rows only: nothing is added when the list is empty. */
export async function fetchPublishedVenues(citySlug: string): Promise<PublicVenue[]> {
  const { data, error } = await db()
    .from('venues')
    .select('*')
    .eq('city_slug', citySlug)
    .eq('is_published', true)
    .order('name', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(toPublicVenue);
}

/** Upcoming published events of the published venues of a city. */
export async function fetchAgenda(citySlug: string): Promise<AgendaEvent[]> {
  const venues = await fetchPublishedVenues(citySlug);
  if (!venues.length) return [];
  const { data, error } = await db()
    .from('events')
    .select('*')
    .in(
      'venue_id',
      venues.map((venue) => venue.id),
    )
    .eq('is_published', true)
    .gte('ends_at', new Date().toISOString())
    .order('starts_at', { ascending: true });
  if (error) throw error;
  const byId = new Map(venues.map((venue) => [venue.id, venue]));
  return (data ?? []).flatMap((row) => {
    const event = toAgendaEvent(row, byId);
    return event ? [event] : [];
  });
}

export type VenueSheetContent = {
  venue: PublicVenue;
  events: AgendaEvent[];
  offers: PublicOffer[];
};

/** One published venue with its upcoming events and its offers still valid, or null. */
export async function fetchVenueSheet(venueId: string): Promise<VenueSheetContent | null> {
  const { data: row, error } = await db()
    .from('venues')
    .select('*')
    .eq('id', venueId)
    .eq('is_published', true)
    .maybeSingle();
  if (error) throw error;
  if (!row) return null;
  const venue = toPublicVenue(row);
  const now = new Date().toISOString();
  const [events, offers] = await Promise.all([
    db()
      .from('events')
      .select('*')
      .eq('venue_id', venueId)
      .eq('is_published', true)
      .gte('ends_at', now)
      .order('starts_at', { ascending: true }),
    db()
      .from('offers')
      .select('*')
      .eq('venue_id', venueId)
      .eq('is_published', true)
      .gt('valid_until', now)
      .order('valid_until', { ascending: true }),
  ]);
  if (events.error) throw events.error;
  if (offers.error) throw offers.error;
  const byId = new Map([[venue.id, venue]]);
  return {
    venue,
    events: (events.data ?? []).flatMap((item) => {
      const event = toAgendaEvent(item, byId);
      return event ? [event] : [];
    }),
    offers: (offers.data ?? []).map((offer) => ({
      id: offer.id,
      venue_id: offer.venue_id,
      title: offer.title,
      description: offer.description,
      valid_until: offer.valid_until,
      kind: offer.kind,
      event_id: offer.event_id,
    })),
  };
}

/** The signed-in user's own states, by event. Only their own rows are readable. */
export async function fetchMyEventInterest(): Promise<Record<string, EventInterestKind>> {
  const userId = await requireUserId();
  const { data, error } = await db()
    .from('event_interest')
    .select('event_id, kind')
    .eq('user_id', userId);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((row) => [row.event_id, row.kind]));
}

/** Sets, replaces or (with null) clears the state for an event. Returns the state that applies. */
export async function setEventInterest(
  eventId: string,
  kind: EventInterestKind | null,
): Promise<EventInterestKind | null> {
  const { data, error } = await db().rpc('set_event_interest', { p_event: eventId, p_kind: kind });
  if (error) throw error;
  return data ?? null;
}
