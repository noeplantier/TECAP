import { db, requireUserId } from './client';

/** Stores a position the person chose to share. It is never returned to other clients. */
export async function savePrivateLocation(input: {
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
  expiresAt?: string | null;
}) {
  const userId = await requireUserId();
  const now = new Date().toISOString();
  const { error } = await db()
    .from('user_location_private')
    .upsert(
      {
        user_id: userId,
        latitude: input.latitude,
        longitude: input.longitude,
        accuracy_m: input.accuracyM ?? null,
        consented_at: now,
        updated_at: now,
        // A shared position is temporary by default: it stops counting after 24 hours.
        expires_at: input.expiresAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      },
      { onConflict: 'user_id' },
    );
  if (error) throw error;
  const { error: profileError } = await db()
    .from('profiles')
    .update({ location_consent: true })
    .eq('id', userId);
  if (profileError) throw profileError;
}

export async function deletePrivateLocation() {
  const userId = await requireUserId();
  const { error } = await db().from('user_location_private').delete().eq('user_id', userId);
  if (error) throw error;
  const { error: profileError } = await db()
    .from('profiles')
    .update({ location_consent: false })
    .eq('id', userId);
  if (profileError) throw profileError;
}
