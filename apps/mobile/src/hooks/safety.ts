import { useMutation, useQueryClient } from '@tanstack/react-query';
import { blockProfile, reportProfile, unblockProfile } from '../services';
import { queryKeys } from './queryKeys';

/** Blocking hides the person everywhere, so every list that could show them is refreshed. */
export function useBlockProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetId: string) => blockProfile(targetId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.blockedProfiles });
      void queryClient.invalidateQueries({ queryKey: queryKeys.matches });
      void queryClient.invalidateQueries({ queryKey: queryKeys.discover });
      void queryClient.invalidateQueries({ queryKey: queryKeys.unreadMessages });
      void queryClient.invalidateQueries({ queryKey: queryKeys.hotspotsAll });
      queryClient.removeQueries({ queryKey: ['conversation-messages'] });
      queryClient.removeQueries({ queryKey: ['match-profile'] });
      queryClient.removeQueries({ queryKey: ['catch-requests'] });
    },
  });
}

export function useUnblockProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetId: string) => unblockProfile(targetId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.blockedProfiles });
      void queryClient.invalidateQueries({ queryKey: queryKeys.matches });
      void queryClient.invalidateQueries({ queryKey: queryKeys.discover });
    },
  });
}

export function useReportProfile() {
  return useMutation({
    mutationFn: (input: Parameters<typeof reportProfile>[0]) => reportProfile(input),
  });
}
