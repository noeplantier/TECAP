import { isBackendEnabled } from '../lib/runtime';
import { supabase } from '../lib/supabase';

/** Raised when code tries to reach the backend while the app is in demo or misconfigured mode. */
export class BackendUnavailableError extends Error {
  constructor() {
    super('Le serveur TÉCAP n’est pas activé dans cette version.');
    this.name = 'BackendUnavailableError';
  }
}

/** Raised when an action needs a signed-in user and there is no session. */
export class SessionMissingError extends Error {
  constructor() {
    super('Session absente. Reconnecte-toi pour continuer.');
    this.name = 'SessionMissingError';
  }
}

/**
 * The only way services reach Supabase. In demo/misconfigured mode it throws before any
 * request is made, so the placeholder client can never produce a network call.
 */
export function db() {
  if (!isBackendEnabled) throw new BackendUnavailableError();
  return supabase;
}

/** Reads the locally stored session (refreshing it when expired); no extra network round trip. */
export async function requireUserId(): Promise<string> {
  const { data, error } = await db().auth.getSession();
  if (error || !data.session) throw new SessionMissingError();
  return data.session.user.id;
}
