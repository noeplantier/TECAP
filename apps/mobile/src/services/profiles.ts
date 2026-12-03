import { db, requireUserId } from './client';
import { removePrivatePhoto, uploadPrivatePhoto } from './photos';

export type OwnProfile = {
  first_name: string;
  city: string;
  bio: string;
  seeking: string | null;
  discover_visible: boolean;
  birth_date: string;
  gender: string | null;
  avatar_path: string | null;
  occupation?: string;
  favorite_outing?: string | null;
  interests?: string[];
  favorite_places?: string[];
};

export type OwnProfileUpdate = Partial<
  Pick<
    OwnProfile,
    | 'first_name'
    | 'city'
    | 'bio'
    | 'seeking'
    | 'discover_visible'
    | 'avatar_path'
    | 'occupation'
    | 'favorite_outing'
    | 'interests'
    | 'favorite_places'
  > & {
    city_slug: string | null;
  }
>;

const OWN_PROFILE_SELECT =
  'first_name, city, bio, seeking, discover_visible, birth_date, gender, avatar_path, occupation, favorite_outing, interests, favorite_places';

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
  const path = await uploadPrivatePhoto(input);
  let profile: OwnProfile;
  try {
    profile = await updateOwnProfile({ avatar_path: path });
  } catch (error) {
    await removePrivatePhoto(path);
    throw error;
  }
  const previous = input.previousAvatar;
  if (previous && previous.startsWith(`${userId}/`) && previous !== path) {
    await removePrivatePhoto(previous);
  }
  return profile;
}
