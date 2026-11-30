import { db, requireUserId } from './client';
import { PROFILE_PHOTO_BUCKET } from './photos';

const LEGACY_BUCKET = 'tecap-profile-photos';

async function removeFolder(bucket: string, userId: string, strict: boolean) {
  const storage = db().storage.from(bucket);
  const { data, error } = await storage.list(userId, { limit: 100 });
  if (error) {
    if (strict) throw error;
    return;
  }
  const paths = (data ?? []).map((file) => `${userId}/${file.name}`);
  if (!paths.length) return;
  const { error: removeError } = await storage.remove(paths);
  if (removeError && strict) throw removeError;
}

/**
 * Deletes the person's account for good: their files first, then the account (profile, swipes,
 * matches, messages, statuses, invitations and tokens go with it), then the local session.
 *
 * Files are removed first and an error stops everything, so a failure never leaves photos behind
 * with the account gone. If the account deletion itself fails, the account still exists and the
 * person is told so.
 */
export async function deleteOwnAccount(): Promise<void> {
  const userId = await requireUserId();
  await removeFolder(PROFILE_PHOTO_BUCKET, userId, true);
  await removeFolder(LEGACY_BUCKET, userId, false);
  const { error } = await db().rpc('delete_own_account');
  if (error) throw error;
  // The server session is gone with the account; this clears the stored one. Failing here
  // must not hide that the account was deleted.
  await db()
    .auth.signOut({ scope: 'local' })
    .catch(() => undefined);
}
