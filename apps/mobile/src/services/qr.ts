import type { QrSupport } from '@tecap/supabase-types';
import { db } from './client';

export type { QrSupport };

/** A venue as the admin picks it. Only what is needed to name a file and a sheet. */
export type AdminVenue = { id: string; name: string; citySlug: string; slug: string };

/** One printed code, with counts. Never a person: a count of scans and of sign-ups. */
export type QrLink = {
  id: string;
  venueId: string;
  venueName: string;
  code: string;
  support: QrSupport;
  isActive: boolean;
  revokedAt: string | null;
  createdAt: string;
  scans: number;
  registrations: number;
  validated: number;
};

/** True for a TÉCAP admin. The database decides everything; this only shows or hides a door. */
export async function isPlatformAdmin(): Promise<boolean> {
  const { data, error } = await db().rpc('is_platform_admin');
  if (error) throw error;
  return data === true;
}

export async function fetchAdminVenues(): Promise<AdminVenue[]> {
  const { data, error } = await db()
    .from('venues')
    .select('id, name, city_slug, slug')
    .order('name', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((venue) => ({
    id: venue.id,
    name: venue.name,
    citySlug: venue.city_slug,
    slug: venue.slug,
  }));
}

export async function fetchQrLinks(venueId: string): Promise<QrLink[]> {
  const { data, error } = await db().rpc('admin_qr_links', { p_venue: venueId });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    venueId: row.venue_id,
    venueName: row.venue_name,
    code: row.code,
    support: row.support,
    isActive: row.is_active,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    scans: Number(row.scans),
    registrations: Number(row.registrations),
    validated: Number(row.validated),
  }));
}

/** Creates a code for a venue and a support; returns the short code. */
export async function createQrLink(venueId: string, support: QrSupport): Promise<string> {
  const { data, error } = await db().rpc('admin_create_qr_link', {
    p_venue: venueId,
    p_support: support,
  });
  if (error) throw error;
  return String(data);
}

export async function revokeQrLink(linkId: string): Promise<void> {
  const { error } = await db().rpc('admin_revoke_qr_link', { p_link: linkId });
  if (error) throw error;
}

/** Revokes the code and issues a new one for the same venue and support. Counts stay. */
export async function regenerateQrLink(linkId: string): Promise<string> {
  const { data, error } = await db().rpc('admin_regenerate_qr_link', { p_link: linkId });
  if (error) throw error;
  return String(data);
}
