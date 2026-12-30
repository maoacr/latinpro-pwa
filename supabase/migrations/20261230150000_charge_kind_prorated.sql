-- P5 (ADR-0037 L59), step 1 of 2: the charge kind of the automatic first-month charge.
--
-- Alone in its own migration because PostgreSQL does not allow using a new enum value in
-- the transaction that adds it (the next migration names it in a check constraint).

alter type public.charge_kind add value if not exists 'prorated';

notify pgrst, 'reload schema';
