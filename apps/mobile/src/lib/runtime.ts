import { isSupabaseConfigured } from './supabase';

/**
 * - `backend`: EXPO_PUBLIC_USE_SUPABASE=true and URL + anon key are present.
 * - `demo`: the backend was not requested; local, clearly labelled fictional data.
 * - `misconfigured`: the backend was requested but the public config is incomplete. The app
 *   shows an explicit error instead of silently falling back to mock data.
 */
export type AppMode = 'backend' | 'demo' | 'misconfigured';

export function resolveAppMode(input: { useSupabase?: string; configured: boolean }): AppMode {
  if (input.useSupabase !== 'true') return 'demo';
  return input.configured ? 'backend' : 'misconfigured';
}

export const appMode: AppMode = resolveAppMode({
  useSupabase: process.env.EXPO_PUBLIC_USE_SUPABASE,
  configured: isSupabaseConfigured,
});
export const isBackendEnabled = appMode === 'backend';
export const isDemoMode = appMode === 'demo';
export const isMisconfigured = appMode === 'misconfigured';
