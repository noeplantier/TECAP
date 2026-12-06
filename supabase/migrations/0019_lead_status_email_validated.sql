-- TÉCAP 0019 — a new pre-registration status: the e-mail address was confirmed.
--
-- Written locally and NOT applied to any remote project. Apply after 0018 (see verify.md).
-- Alone in its file: a new enum value cannot be used in the transaction that adds it.

alter type public.lead_status add value if not exists 'EMAIL_VALIDE';
