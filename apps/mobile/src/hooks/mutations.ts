import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  addGalleryPhoto,
  createOwnProfile,
  deleteAllNotifications,
  deleteNotification,
  deleteOwnAccount,
  removeGalleryPhoto,
  setMainPhoto,
  setPhotoCaption,
  deletePrivateLocation,
  joinZoneWaitlist,
  markNotificationsRead,
  publishStatus,
  removeStatus,
  savePrivateLocation,
  updateOwnProfile,
  uploadProfilePhoto,
  type OwnProfileUpdate,
} from '../services';
import { queryKeys } from './queryKeys';

/**
 * Mutations resolve only after the server confirmed the write and reject otherwise, so a
 * caller can never show a success for something that was not saved. Cache invalidation lives
 * here, once, instead of being repeated in every screen.
 */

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
  return useMutation({
    mutationFn: (input: Parameters<typeof publishStatus>[0]) => publishStatus(input),
    onSuccess: invalidate,
  });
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

/** Both resolve only once the server deleted the rows; the lists then refetch. */
export function useDeleteNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNotification(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  });
}

export function useDeleteAllNotifications() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteAllNotifications(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  });
}

export function useSetPhotoCaption() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ path, caption }: { path: string; caption: string }) =>
      setPhotoCaption(path, caption),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.ownGallery }),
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
    mutationFn: (input: Parameters<typeof uploadProfilePhoto>[0]) => uploadProfilePhoto(input),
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
    mutationFn: (input: Parameters<typeof savePrivateLocation>[0]) => savePrivateLocation(input),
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
    mutationFn: (input: Parameters<typeof joinZoneWaitlist>[0]) => joinZoneWaitlist(input),
    onSuccess: (status) => queryClient.setQueryData(queryKeys.waitlist(status.citySlug), status),
  });
}

export function useCreateOwnProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof createOwnProfile>[0]) => createOwnProfile(input),
    onSuccess: (profile) => {
      queryClient.setQueryData(queryKeys.ownProfile, profile);
    },
  });
}

function useRefreshPhotos() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.ownGallery }),
      queryClient.invalidateQueries({ queryKey: queryKeys.ownProfile }),
      queryClient.invalidateQueries({ queryKey: queryKeys.selfSummary }),
      queryClient.invalidateQueries({ queryKey: queryKeys.discover }),
    ]);
}

export function useAddGalleryPhoto() {
  const refresh = useRefreshPhotos();
  return useMutation({
    mutationFn: (input: Parameters<typeof addGalleryPhoto>[0]) => addGalleryPhoto(input),
    onSuccess: refresh,
  });
}

export function useRemoveGalleryPhoto() {
  const refresh = useRefreshPhotos();
  return useMutation({
    mutationFn: (path: string) => removeGalleryPhoto(path),
    onSuccess: refresh,
  });
}

export function useSetMainPhoto() {
  const refresh = useRefreshPhotos();
  return useMutation({ mutationFn: (path: string) => setMainPhoto(path), onSuccess: refresh });
}

/** Deletes the account for good. The session provider signs the UI out and wipes local data. */
export function useDeleteAccount() {
  return useMutation({ mutationFn: () => deleteOwnAccount() });
}
