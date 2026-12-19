import type { MemberRole, VenuePlan } from '@tecap/supabase-types';
import type { Figures } from '../lib/figures';
import { db } from './client';

export type PartnershipStatus = 'prospect' | 'active' | 'paused';

export type FiguresRange = { from?: string; to?: string };
export type GlobalCounter = {
  scans: number;
  registrations: number;
  validated: number;
  byCity: { city: string; registrations: number; validated: number }[];
};

type FigureRow = {
  venue_id: string;
  venue_name: string;
  city_slug: string;
  scans: number | string;
  registrations: number | string;
  validated: number | string;
  conversion: number | string | null;
};

function toFigures(row: FigureRow): Figures {
  return {
    venueId: row.venue_id,
    venueName: row.venue_name,
    citySlug: row.city_slug,
    scans: Number(row.scans),
    registrations: Number(row.registrations),
    validated: Number(row.validated),
    conversion: row.conversion === null ? null : Number(row.conversion),
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Réponse invalide.');
  }
  return value as Record<string, unknown>;
}

/** Everything counted so far, including sign-ups that did not come through a QR code. */
export async function fetchGlobalCounter(): Promise<GlobalCounter> {
  const { data, error } = await db().rpc('admin_global_counter');
  if (error) throw error;
  const result = asRecord(data);
  const cities = Array.isArray(result.byCity) ? result.byCity : [];
  return {
    scans: Number(result.scans ?? 0),
    registrations: Number(result.registrations ?? 0),
    validated: Number(result.validated ?? 0),
    byCity: cities.map((item) => {
      const city = asRecord(item);
      return {
        city: String(city.city ?? ''),
        registrations: Number(city.registrations ?? 0),
        validated: Number(city.validated ?? 0),
      };
    }),
  };
}

/** Per venue, best first. Admin only. */
export async function fetchVenueRanking(
  range: FiguresRange & { citySlug?: string },
): Promise<Figures[]> {
  const { data, error } = await db().rpc('admin_venue_ranking', {
    p_from: range.from,
    p_to: range.to,
    p_city_slug: range.citySlug,
  });
  if (error) throw error;
  return (data ?? []).map(toFigures);
}

/** The partner's own venues, as counts. */
export async function fetchMyVenueStats(range: FiguresRange): Promise<Figures[]> {
  const { data, error } = await db().rpc('get_my_venue_stats', {
    p_from: range.from,
    p_to: range.to,
  });
  if (error) throw error;
  return (data ?? []).map(toFigures);
}

/** What the admin sees and sets about a venue's partnership. */
export type AdminVenueRecord = {
  id: string;
  name: string;
  citySlug: string;
  slug: string;
  plan: VenuePlan | null;
  isPublished: boolean;
  status: PartnershipStatus;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
};

export type AdminVenueInput = {
  name: string;
  citySlug: string;
  plan: VenuePlan | null;
  isPublished: boolean;
  status: PartnershipStatus;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
};

export async function fetchAdminVenueRecords(): Promise<AdminVenueRecord[]> {
  const [venues, privates] = await Promise.all([
    db()
      .from('venues')
      .select('id, name, city_slug, slug, plan, is_published')
      .order('name', { ascending: true }),
    db()
      .from('venue_private')
      .select('venue_id, status, contact_name, contact_email, contact_phone'),
  ]);
  if (venues.error) throw venues.error;
  if (privates.error) throw privates.error;
  const byVenue = new Map((privates.data ?? []).map((row) => [row.venue_id, row]));
  return (venues.data ?? []).map((venue) => {
    const extra = byVenue.get(venue.id);
    return {
      id: venue.id,
      name: venue.name,
      citySlug: venue.city_slug,
      slug: venue.slug,
      plan: venue.plan,
      isPublished: venue.is_published,
      status: extra?.status ?? 'prospect',
      contactName: extra?.contact_name ?? '',
      contactEmail: extra?.contact_email ?? '',
      contactPhone: extra?.contact_phone ?? '',
    };
  });
}

async function savePartnership(venueId: string, input: AdminVenueInput): Promise<void> {
  const { error } = await db().from('venue_private').upsert(
    {
      venue_id: venueId,
      status: input.status,
      contact_name: input.contactName.trim(),
      contact_email: input.contactEmail.trim(),
      contact_phone: input.contactPhone.trim(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'venue_id' },
  );
  if (error) throw error;
}

/** Thrown when the venue exists but its partnership details could not be saved. */
export class PartialVenueSaveError extends Error {
  constructor(
    public venueId: string,
    public cause: unknown,
  ) {
    super('Le lieu est créé, mais son statut et son contact ne sont pas enregistrés.');
    this.name = 'PartialVenueSaveError';
  }
}

/** A venue without a partner account yet (a prospect). Slug and codes come from the database. */
export async function createAdminVenue(input: AdminVenueInput): Promise<string> {
  const { data, error } = await db()
    .from('venues')
    .insert({
      name: input.name.trim(),
      city_slug: input.citySlug,
      plan: input.plan,
      is_published: input.isPublished,
    })
    .select('id')
    .single();
  if (error) throw error;
  try {
    await savePartnership(data.id, input);
  } catch (cause) {
    throw new PartialVenueSaveError(data.id, cause);
  }
  return data.id;
}

export async function updateAdminVenue(venueId: string, input: AdminVenueInput): Promise<void> {
  const { error } = await db()
    .from('venues')
    .update({
      name: input.name.trim(),
      city_slug: input.citySlug,
      plan: input.plan,
      is_published: input.isPublished,
    })
    .eq('id', venueId);
  if (error) throw error;
  await savePartnership(venueId, input);
}

/** Removal on request: the personal data goes, the anonymous count stays. */
export async function anonymizePreregistration(email: string): Promise<boolean> {
  const { data, error } = await db().rpc('admin_anonymize_preregistration', {
    p_email: email.trim(),
  });
  if (error) throw error;
  return data === true;
}

export type VenueTeamMember = {
  userId: string;
  firstName: string;
  email: string;
  role: MemberRole;
};

export type AddMemberResult = 'added' | 'already_member' | 'unknown_account';

/** A venue's team. Admin only: the server refuses everyone else. */
export async function fetchVenueTeam(venueId: string): Promise<VenueTeamMember[]> {
  const { data, error } = await db().rpc('admin_venue_members', { p_venue: venueId });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    userId: row.user_id,
    firstName: row.first_name,
    email: row.email,
    role: row.role,
  }));
}

export async function addVenueTeamMember(
  venueId: string,
  email: string,
  role: MemberRole,
): Promise<AddMemberResult> {
  const { data, error } = await db().rpc('admin_add_venue_member_by_email', {
    p_venue: venueId,
    p_email: email.trim(),
    p_role: role,
  });
  if (error) throw error;
  return data as AddMemberResult;
}

export async function setVenueTeamRole(
  venueId: string,
  userId: string,
  role: MemberRole,
): Promise<void> {
  const { error } = await db().rpc('admin_set_member_role', {
    p_venue: venueId,
    p_user: userId,
    p_role: role,
  });
  if (error) throw error;
}

export async function removeVenueTeamMember(venueId: string, userId: string): Promise<void> {
  const { error } = await db().rpc('admin_remove_venue_member', {
    p_venue: venueId,
    p_user: userId,
  });
  if (error) throw error;
}
