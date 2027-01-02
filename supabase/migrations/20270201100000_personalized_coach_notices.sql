-- The athlete books a day and an hour, and the admin assigns the coach afterwards (owner, L109).
-- Two notices that did not exist (ADR-0039).
--
-- Alone in its file: a new enum value cannot be used in the transaction that adds it.
alter type public.notice_kind add value if not exists 'personalized_to_assign';
alter type public.notice_kind add value if not exists 'personalized_coach';

comment on type public.notice_kind is
  'What a notice tells (ADR-0039). personalized_to_assign: an admin has a class without a coach; '
  'personalized_coach: the athlete has a coach for her class, another one, or none for now (ADR-0038, L109).';

notify pgrst, 'reload schema';
