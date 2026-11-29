import { db, requireUserId } from './client';
import { PROFILE_PHOTO_BUCKET } from './photos';

export type OwnProfile = {
  first_name: string;
  city: string;
  bio: string;
  seeking: string | null;
  discover_visible: boolean;
  birth_date: string;
  gender: string | null;
  avatar_path: string | null;
};

export type OwnProfileUpdate = Partial<
  Pick<
    OwnProfile,
    'first_name' | 'city' | 'bio' | 'seeking' | 'discover_visible' | 'avatar_path'
  > & {
    city_slug: string | null;
  }
>;

const OWN_PROFILE_SELECT =
  'first_name, city, bio, seeking, discover_visible, birth_date, gender, avatar_path';

/** Returns null when the signed-in user has no profile yet (first sign-in). */
export async function fetchOwnProfile(): Promise<OwnProfile | null> {
  const userId = await requireUserId();
  const { data, error } = await db()
    .from('profiles')
    .select(OWN_PROFILE_SELECT)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as OwnProfile | null) ?? null;
}

/**
 * Creates the profile from details the person typed themselves. Role and 18+ verification are
 * never sent: the server derives them (0009 column grants + guard trigger).
 */
export async function createOwnProfile(input: {
  firstName: string;
  birthDate: string;
  city: string;
  citySlug: string;
}): Promise<OwnProfile> {
  const userId = await requireUserId();
  const now = new Date().toISOString();
  const { error } = await db().from('profiles').insert({
    id: userId,
    first_name: input.firstName,
    birth_date: input.birthDate,
    city: input.city,
    city_slug: input.citySlug,
    bio: '',
    consent_terms_at: now,
    discover_visible: true,
    location_consent: false,
  });
  if (error) throw error;
  const created = await fetchOwnProfile();
  if (!created) throw new Error('Profil introuvable après création.');
  return created;
}

export async function updateOwnProfile(patch: OwnProfileUpdate): Promise<OwnProfile> {
  const userId = await requireUserId();
  const { data, error } = await db()
    .from('profiles')
    .update(patch)
    .eq('id', userId)
    .select(OWN_PROFILE_SELECT)
    .single();
  if (error) throw error;
  return data as OwnProfile;
}

export async function fetchSelfSummary(): Promise<{
  first_name: string;
  avatar_path: string | null;
} | null> {
  const userId = await requireUserId();
  const { data, error } = await db()
    .from('profiles')
    .select('first_name, avatar_path')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Photo storage: private bucket, the profile stores the object path (never a public URL).
export const MAX_PROFILE_PHOTO_BYTES = 8 * 1024 * 1024;
const PROFILE_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** A photo problem whose message is safe to show as-is. */
export class PhotoUploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PhotoUploadError';
  }
}

/**
 * Uploads the chosen image, then points the profile at it. If the profile update fails the
 * uploaded object is removed, so a failure never leaves a half-saved photo behind.
 */
export async function uploadProfilePhoto(input: {
  uri: string;
  mimeType?: string | null;
  previousAvatar?: string | null;
}): Promise<OwnProfile> {
  const userId = await requireUserId();
  const response = await fetch(input.uri);
  if (!response.ok) throw new PhotoUploadError('Cette image n’a pas pu être ouverte.');
  const blob = await response.blob();
  if (blob.size > MAX_PROFILE_PHOTO_BYTES)
    throw new PhotoUploadError('Choisis une image de moins de 8 Mo.');
  const contentType = (input.mimeType ?? blob.type ?? 'image/jpeg').toLowerCase();
  if (!PROFILE_PHOTO_TYPES.has(contentType))
    throw new PhotoUploadError('Formats acceptés : JPG, PNG ou WebP.');
  const extension =
    contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  const storage = db().storage.from(PROFILE_PHOTO_BUCKET);
  const objectPath = `${userId}/avatar-${Date.now()}.${extension}`;
  const { data: uploaded, error: uploadError } = await storage.upload(objectPath, blob, {
    cacheControl: '3600',
    contentType,
    upsert: false,
  });
  if (uploadError) {
    if (/bucket.*(not found|does not exist)|not found.*bucket/i.test(uploadError.message))
      throw new PhotoUploadError('Stockage photo non configuré. Applique les migrations Supabase.');
    throw uploadError;
  }
  let profile: OwnProfile;
  try {
    profile = await updateOwnProfile({ avatar_path: uploaded.path });
  } catch (error) {
    await storage.remove([uploaded.path]).catch(() => undefined);
    throw error;
  }
  const previous = input.previousAvatar;
  if (previous && previous.startsWith(`${userId}/`) && previous !== uploaded.path) {
    await storage.remove([previous]).catch(() => undefined);
  }
  return profile;
}
