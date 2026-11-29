import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { isBackendEnabled } from '../lib/runtime';
import {
  respondToCatchRequest,
  sendCatchRequest,
  subscribeToTable,
  type CatchRequest,
} from '../services';
import { queryKeys } from './queryKeys';

function useReplaceRequest(matchId: string | undefined) {
  const queryClient = useQueryClient();
  return (request: CatchRequest) => {
    queryClient.setQueryData<CatchRequest[]>(queryKeys.catchRequests(matchId), (old) => {
      const rest = (old ?? []).filter((item) => item.id !== request.id);
      return [request, ...rest].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    });
    void queryClient.invalidateQueries({ queryKey: queryKeys.matches });
  };
}

/** Accept, decline or propose something else. Resolves only once the server stored the answer. */
export function useRespondToCatchRequest(matchId: string | undefined) {
  const replace = useReplaceRequest(matchId);
  return useMutation({
    mutationFn: (input: Parameters<typeof respondToCatchRequest>[0]) =>
      respondToCatchRequest(input),
    onSuccess: replace,
  });
}

/** Pass one `clientRequestId` per invitation and reuse it on retry: the server keeps one. */
export function useSendCatchRequest(matchId: string | undefined) {
  const replace = useReplaceRequest(matchId);
  return useMutation({
    mutationFn: (input: Parameters<typeof sendCatchRequest>[0]) => sendCatchRequest(input),
    onSuccess: replace,
  });
}

/** Both people see an invitation change as it happens. Cleaned up on unmount. */
export function useCatchRequestsRealtime(matchId: string | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!isBackendEnabled || !matchId) return;
    const refresh = () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.catchRequests(matchId) });
    return subscribeToTable({
      channel: `tecap-catch-${matchId}`,
      table: 'catch_tonight_requests',
      filter: `match_id=eq.${matchId}`,
      onChange: refresh,
      onReconnect: refresh,
    });
  }, [matchId, queryClient]);
}
