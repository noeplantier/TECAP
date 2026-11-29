import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createOwnProfile,
  deletePrivateLocation,
  joinRennesWaitlist,
  markNotificationsRead,
  publishStatus,
  recordSwipe,
  removeStatus,
  savePrivateLocation,
  sendMessage,
  updateOwnProfile,
  uploadProfilePhoto,
  type OwnProfileUpdate,
  type SwipeDirection,
} from '../services';
import { queryKeys } from './queryKeys';

/**
 * Mutations resolve only after the server confirmed the write and reject otherwise, so a
 * caller can never show a success for something that was not saved. Cache invalidation lives
 * here, once, instead of being repeated in every screen.
 */

export function useRecordSwipe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { profileId: string; direction: SwipeDirection }) =>
      recordSwipe(input.profileId, input.direction),
    onSuccess: (result) => {
      if (result.matched) void queryClient.invalidateQueries({ queryKey: queryKeys.matches });
    },
  });
}

export function useSendMessage(matchId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; clientMessageId?: string }) =>
      sendMessage({ matchId: matchId!, ...input }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.conversation(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.matches }),
        queryClient.invalidateQueries({ queryKey: queryKeys.unreadMessages }),
      ]);
    },
  });
}

function useInvalidateStatus() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.ownStatus }),
      queryClient.invalidateQueries({ queryKey: queryKeys.discover }),
      queryClient.invalidateQueries({ queryKey: queryKeys.hotspotsAll }),
    ]);
}

export function usePublishStatus() {
  const invalidate = useInvalidateStatus();
  return useMutation({ mutationFn: publishStatus, onSuccess: invalidate });
}

export function useRemoveStatus() {
  const invalidate = useInvalidateStatus();
  return useMutation({ mutationFn: removeStatus, onSuccess: invalidate });
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markNotificationsRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  });
}

export function useUpdateOwnProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: OwnProfileUpdate) => updateOwnProfile(patch),
    onSuccess: (profile) => {
      queryClient.setQueryData(queryKeys.ownProfile, profile);
      void queryClient.invalidateQueries({ queryKey: queryKeys.discover });
      void queryClient.invalidateQueries({ queryKey: queryKeys.hotspotsAll });
    },
  });
}

export function useUploadProfilePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: uploadProfilePhoto,
    onSuccess: (profile) => {
      queryClient.setQueryData(queryKeys.ownProfile, profile);
      void queryClient.invalidateQueries({ queryKey: queryKeys.selfSummary });
      void queryClient.invalidateQueries({ queryKey: queryKeys.discover });
    },
  });
}

export function useSavePrivateLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: savePrivateLocation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.discover }),
  });
}

export function useDeletePrivateLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deletePrivateLocation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.discover }),
  });
}

export function useJoinWaitlist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: joinRennesWaitlist,
    onSuccess: (status) => queryClient.setQueryData(queryKeys.waitlist, status),
  });
}

export function useCreateOwnProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createOwnProfile,
    onSuccess: (profile) => {
      queryClient.setQueryData(queryKeys.ownProfile, profile);
    },
  });
}
