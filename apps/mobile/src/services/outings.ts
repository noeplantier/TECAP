import type { Tables, TablesInsert } from '@tecap/supabase-types';
import type { PoiCategory } from '../lib/mapData';
import { DEFAULT_ZONE } from '../lib/zones';
import { db, requireUserId } from './client';

export type EveningStatus = Tables<'evening_statuses'>;
export type PointOfInterest = Tables<'points_of_interest'>;
export type Hotspot = {
  city: string;
  venue: string;
  activityType: string;
  memberCount: number;
};

export function statusTypeFor(
  activityType: string,
): TablesInsert<'evening_statuses'>['status_type'] {
  if (activityType.includes('bar') || activityType.includes('Verre')) return 'bar';
  if (activityType.includes('Restaurant')) return 'restaurant';
  if (activityType.includes('Concert')) return 'concert';
  if (activityType.includes('Club')) return 'club';
  if (activityType.includes('Match')) return 'match';
  if (activityType.includes('Plage')) return 'beach';
  if (activityType.includes('Chill') || activityType.includes('amis')) return 'chill';
  return 'other';
}

export async function fetchOwnStatus(): Promise<EveningStatus | null> {
  const userId = await requireUserId();
  const { data, error } = await db()
    .from('evening_statuses')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function publishStatus(input: {
  activityType: string;
  city: string;
  venue?: string;
  durationMinutes?: number;
}) {
  const userId = await requireUserId();
  const row: TablesInsert<'evening_statuses'> = {
    user_id: userId,
    city: input.city,
    status_type: statusTypeFor(input.activityType),
    venue: input.venue ?? null,
    expires_at: new Date(Date.now() + (input.durationMinutes ?? 120) * 60 * 1000).toISOString(),
  };
  const { error } = await db().from('evening_statuses').upsert(row, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function removeStatus() {
  const userId = await requireUserId();
  const { error } = await db().from('evening_statuses').delete().eq('user_id', userId);
  if (error) throw error;
}

export async function fetchEvents() {
  const { data, error } = await db()
    .from('events')
    .select('*')
    .eq('is_published', true)
    .order('starts_at', { ascending: true });
  if (error) throw error;
  return data;
}

export async function fetchLaunchAreas() {
  const { data, error } = await db()
    .from('launch_areas')
    .select('*')
    .eq('is_open', true)
    .order('name', { ascending: true });
  if (error) throw error;
  return data;
}

export async function fetchHotspots(citySlug?: string): Promise<Hotspot[]> {
  const { data, error } = await db().rpc('get_evening_hotspots', {
    p_city_slug: citySlug,
    p_min_members: 3,
    p_limit: 30,
  });
  if (error) throw error;
  if (!Array.isArray(data)) return [];
  return (
    data as Array<{ city: string; venue: string; activity_type: string; member_count: number }>
  ).map((hotspot) => ({
    city: hotspot.city,
    venue: hotspot.venue,
    activityType: hotspot.activity_type,
    memberCount: Number(hotspot.member_count),
  }));
}

export async function fetchPointsOfInterest(
  citySlug: string = DEFAULT_ZONE.slug,
  category?: PoiCategory,
): Promise<PointOfInterest[]> {
  const { data, error } = await db().rpc('get_points_of_interest', {
    p_city_slug: citySlug,
    p_category: category,
    p_limit: 100,
  });
  if (error) throw error;
  return Array.isArray(data) ? (data as PointOfInterest[]) : [];
}
