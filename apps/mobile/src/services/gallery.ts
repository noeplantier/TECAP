import { db, requireUserId } from './client';
import {
  PhotoUploadError,
  removePrivatePhoto,
  signPhotoPaths,
  uploadPrivatePhoto,
  isDirectPhotoUrl,
} from './photos';
import { updateOwnProfile } from './profiles';

export const MAX_GALLERY_PHOTOS = 6;

export type GalleryPhoto = {
  /** Object path in the private bucket (or a direct URL for seed avatars). */
  path: string;
  /** Short-lived signed URL to display, absent when it could not be signed. */
  url?: string;
  isMain: boolean;
};

export type OwnGallery = { avatarPath: string | null; photos: GalleryPhoto[] };

type PhotoRow = { object_path: string; sort_order: number };

async function loadRows(userId: string): Promise<PhotoRow[]> {
  const { data, error } = await db()
    .from('profile_photos')
    .select('object_path, sort_order')
    .eq('user_id', userId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as PhotoRow[];
}

async function loadAvatar(userId: string): Promise<string | null> {
  const { data, error } = await db()
    .from('profiles')
    .select('avatar_path')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.avatar_path ?? null;
}

/**
 * The person's photos: the gallery rows, plus the main photo when it predates the gallery.
 * The main photo comes first.
 */
export async function fetchOwnGallery(): Promise<OwnGallery> {
  const userId = await requireUserId();
  const [rows, avatarPath] = await Promise.all([loadRows(userId), loadAvatar(userId)]);
  const paths = rows.map((row) => row.object_path);
  if (avatarPath && !paths.includes(avatarPath)) paths.unshift(avatarPath);
  const ordered = avatarPath ? [avatarPath, ...paths.filter((p) => p !== avatarPath)] : paths;
  const signed = await signPhotoPaths(ordered);
  return {
    avatarPath,
    photos: ordered.map((path) => ({
      path,
      url: isDirectPhotoUrl(path) ? path : signed.get(path),
      isMain: path === avatarPath,
    })),
  };
}

/** Uploads a photo and adds it to the gallery. The first photo becomes the main one. */
export async function addGalleryPhoto(input: {
  uri: string;
  mimeType?: string | null;
}): Promise<void> {
  const userId = await requireUserId();
  const [rows, avatarPath] = await Promise.all([loadRows(userId), loadAvatar(userId)]);
  const count = new Set([
    ...rows.map((row) => row.object_path),
    ...(avatarPath ? [avatarPath] : []),
  ]).size;
  if (count >= MAX_GALLERY_PHOTOS)
    throw new PhotoUploadError(`${MAX_GALLERY_PHOTOS} photos au maximum. Supprime-en une d’abord.`);
  const path = await uploadPrivatePhoto(input);
  try {
    const { error } = await db()
      .from('profile_photos')
      .insert({ user_id: userId, object_path: path, sort_order: Math.min(count, 9) });
    if (error) throw error;
    if (!avatarPath) await updateOwnProfile({ avatar_path: path });
  } catch (error) {
    // Never leave an upload behind that no row points at.
    await removePrivatePhoto(path);
    throw error;
  }
}

export async function setMainPhoto(path: string): Promise<void> {
  await updateOwnProfile({ avatar_path: path });
}

/** Removes a photo. If it was the main one, the next photo (if any) becomes the main one. */
export async function removeGalleryPhoto(path: string): Promise<void> {
  const userId = await requireUserId();
  const [rows, avatarPath] = await Promise.all([loadRows(userId), loadAvatar(userId)]);
  const { error } = await db()
    .from('profile_photos')
    .delete()
    .eq('user_id', userId)
    .eq('object_path', path);
  if (error) throw error;
  if (avatarPath === path) {
    const next = rows.map((row) => row.object_path).find((candidate) => candidate !== path) ?? null;
    await updateOwnProfile({ avatar_path: next });
  }
  if (!isDirectPhotoUrl(path) && path.startsWith(`${userId}/`)) await removePrivatePhoto(path);
}

/** Another person's gallery, as far as row-level security lets this person see it. */
export async function fetchProfileGallery(profileId: string): Promise<string[]> {
  const { data, error } = await db()
    .from('profile_photos')
    .select('object_path')
    .eq('user_id', profileId)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  const paths = ((data ?? []) as Array<{ object_path: string }>).map((row) => row.object_path);
  const signed = await signPhotoPaths(paths);
  return paths.flatMap((path) => {
    const url = isDirectPhotoUrl(path) ? path : signed.get(path);
    return url ? [url] : [];
  });
}
