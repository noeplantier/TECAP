import type { Session } from '@supabase/supabase-js';
import { db } from './client';

export type { Session };

export async function getCurrentSession(): Promise<Session | null> {
  const { data, error } = await db().auth.getSession();
  if (error) throw error;
  return data.session;
}

/** Subscribes to auth changes for the whole app lifetime. Returns the unsubscribe function. */
export function onAuthChange(listener: (session: Session | null) => void): () => void {
  const { data } = db().auth.onAuthStateChange((_event, session) => listener(session));
  return () => data.subscription.unsubscribe();
}

export async function requestEmailCode(email: string) {
  const { error } = await db().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function verifyEmailCode(email: string, token: string) {
  const { error } = await db().auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await db().auth.signOut();
  if (error) throw error;
}
