-- TÉCAP 0017 — a person can delete their own notifications (one or all).
--
-- Written locally and NOT applied to any remote project. Apply after 0016 (see verify.md).
-- Only a row-level policy: the owner's rows, nothing else. Notifications are still created by the
-- server only (no insert policy for clients).

drop policy if exists notifications_self_delete on public.notifications;
create policy notifications_self_delete on public.notifications
  for delete to authenticated
  using (user_id = auth.uid());

-- Newest-first paging by created_at needs this to stay cheap for people with many notifications.
create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
