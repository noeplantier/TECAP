import { useQuery } from '@tanstack/react-query';
import { isBackendEnabled } from '../lib/runtime';
import { isDirectPhotoUrl, resolvePhotoUrl } from '../services';
import { queryKeys } from './queryKeys';

/**
 * URL to display for a stored photo value. Direct URLs (seed avatars, local previews) pass
 * through; private storage paths are signed on demand and cached for most of their lifetime.
 * Returns undefined while signing or when the photo cannot be shown.
 */
export function usePhotoUrl(value: string | null | undefined): string | undefined {
  const direct = !value || isDirectPhotoUrl(value);
  const signed = useQuery({
    queryKey: queryKeys.photoUrl(value),
    queryFn: () => resolvePhotoUrl(value),
    enabled: isBackendEnabled && !direct,
    staleTime: 50 * 60_000,
  });
  return direct ? (value ?? undefined) : signed.data;
}
