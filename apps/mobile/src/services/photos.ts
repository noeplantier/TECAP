import type { DemoProfile } from '../lib/demo';
import { db } from './client';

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
