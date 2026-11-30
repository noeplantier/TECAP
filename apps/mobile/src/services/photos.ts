import type { DemoProfile } from '../lib/demo';
import { db, requireUserId } from './client';

/** Private bucket from migration 0009. Files live under `<user id>/…`. */
export const PROFILE_PHOTO_BUCKET = 'profile-photos';
const SIGNED_URL_TTL_SECONDS = 60 * 60;

/** Values that can be displayed as they are (seed avatars, local previews). */
export function isDirectPhotoUrl(value: string): boolean {
  return /^(https?:|blob:|data:|file:)/i.test(value);
}

/**
 * Turns private storage paths into short-lived signed URLs, in one request. Storage policies
 * decide who may sign a path: a person only gets URLs for photos they are allowed to see.
 * A path that cannot be signed is simply absent from the result.
 */
export async function signPhotoPaths(
  values: ReadonlyArray<string | null | undefined>,
): Promise<Map<string, string>> {
  const paths = [
    ...new Set(values.filter((v): v is string => Boolean(v) && !isDirectPhotoUrl(v!))),
  ];
  const signed = new Map<string, string>();
  if (!paths.length) return signed;
  const { data, error } = await db()
    .storage.from(PROFILE_PHOTO_BUCKET)
    .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
  if (error || !data) return signed;
  for (const entry of data)
    if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
  return signed;
}

export async function resolvePhotoUrl(
  value: string | null | undefined,
): Promise<string | undefined> {
  if (!value) return undefined;
  if (isDirectPhotoUrl(value)) return value;
  return (await signPhotoPaths([value])).get(value);
}

/**
 * Replaces raw storage paths on cards with signed URLs. A path that could not be signed becomes
 * an empty photo, never a raw path that would render as a broken or misleading URL.
 */
export async function attachSignedPhotos(profiles: DemoProfile[]): Promise<DemoProfile[]> {
  const signed = await signPhotoPaths(profiles.flatMap((p) => [p.photo, ...p.gallery]));
  const resolve = (value: string) =>
    !value ? '' : isDirectPhotoUrl(value) ? value : (signed.get(value) ?? '');
  return profiles.map((profile) => {
    const photo = resolve(profile.photo);
    return { ...profile, photo, gallery: profile.gallery.map(resolve).filter(Boolean) };
  });
}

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
 * Validates and uploads one image into the person's own private folder and returns its object
 * path. Nothing is attached to the profile here: callers do that and remove the object if their
 * own step fails.
 */
export async function uploadPrivatePhoto(input: {
  uri: string;
  mimeType?: string | null;
}): Promise<string> {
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
  const objectPath = `${userId}/photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extension}`;
  const { data, error } = await db()
    .storage.from(PROFILE_PHOTO_BUCKET)
    .upload(objectPath, blob, { cacheControl: '3600', contentType, upsert: false });
  if (error) {
    if (/bucket.*(not found|does not exist)|not found.*bucket/i.test(error.message))
      throw new PhotoUploadError('Stockage photo non configuré. Applique les migrations Supabase.');
    throw error;
  }
  return data.path;
}

/** Best-effort removal of one stored file. A leftover file is harmless and never blocks the user. */
export async function removePrivatePhoto(path: string): Promise<void> {
  await db()
    .storage.from(PROFILE_PHOTO_BUCKET)
    .remove([path])
    .catch(() => undefined);
}
