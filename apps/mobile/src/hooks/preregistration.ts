import { useMutation, useQuery } from '@tanstack/react-query';
import { visitId } from '../lib/preregistration';
import { isBackendEnabled } from '../lib/runtime';
import { DEFAULT_ZONE } from '../lib/zones';
import {
  confirmPreregistration,
  recordQrScan,
  registerPreregistration,
  type ConfirmationOutcome,
  type PreregistrationInput,
  type RegistrationOutcome,
  type ScanResult,
} from '../services';
import { queryKeys } from './queryKeys';

/**
 * Records the scan once per page visit: the answer never goes stale and is not fetched again
 * on focus or reconnection, which would count the same visit twice.
 * Demo mode has no server: it answers as a venue-less code, and the screen says it is a preview.
 */
export function useQrScan(code: string | null) {
  return useQuery<ScanResult>({
    queryKey: queryKeys.qrScan(code),
    enabled: code !== null,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () =>
      isBackendEnabled
        ? recordQrScan(code!, visitId())
        : {
            valid: true,
            venueName: null,
            citySlug: DEFAULT_ZONE.slug,
            cityName: DEFAULT_ZONE.name,
          },
  });
}

export function useRegisterPreregistration() {
  return useMutation<RegistrationOutcome, unknown, PreregistrationInput>({
    mutationFn: async (input) => (isBackendEnabled ? registerPreregistration(input) : 'created'),
  });
}

export function useConfirmPreregistration() {
  return useMutation<ConfirmationOutcome, unknown, string>({
    mutationFn: async (token) => (isBackendEnabled ? confirmPreregistration(token) : 'confirmed'),
  });
}
