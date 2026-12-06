import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isBackendEnabled } from '../lib/runtime';
import {
  createQrLink,
  fetchAdminVenues,
  fetchQrLinks,
  isPlatformAdmin,
  regenerateQrLink,
  revokeQrLink,
  type QrSupport,
} from '../services';
import { queryKeys } from './queryKeys';

/** Never runs without a server, and never retries: a refusal is the answer. */
export const useIsAdmin = () =>
  useQuery({
    queryKey: queryKeys.isAdmin,
    queryFn: isPlatformAdmin,
    enabled: isBackendEnabled,
    staleTime: 5 * 60_000,
    retry: false,
  });

export const useAdminVenues = (enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.adminVenues,
    queryFn: fetchAdminVenues,
    enabled: isBackendEnabled && enabled,
  });

export const useQrLinks = (venueId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.qrLinks(venueId),
    queryFn: () => fetchQrLinks(venueId!),
    enabled: isBackendEnabled && Boolean(venueId),
  });

function useRefreshLinks(venueId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.qrLinks(venueId) });
}

export function useCreateQrLink(venueId: string) {
  const refresh = useRefreshLinks(venueId);
  return useMutation({
    mutationFn: (support: QrSupport) => createQrLink(venueId, support),
    onSuccess: refresh,
  });
}

export function useRevokeQrLink(venueId: string) {
  const refresh = useRefreshLinks(venueId);
  return useMutation({ mutationFn: (linkId: string) => revokeQrLink(linkId), onSuccess: refresh });
}

export function useRegenerateQrLink(venueId: string) {
  const refresh = useRefreshLinks(venueId);
  return useMutation({
    mutationFn: (linkId: string) => regenerateQrLink(linkId),
    onSuccess: refresh,
  });
}
