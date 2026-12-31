-- "Registro civil" is an ID document type (owner, L83).
--
-- ADR-0036  doc_type CC | TI | RC, unique per type + number. A child has a civil registry
--           until she gets her identity card, so without it she could not be registered
--           with her real document.
--
-- Alone in its file: a new enum value cannot be used in the transaction that adds it.
alter type public.doc_type add value if not exists 'RC';

comment on type public.doc_type is
  'ID document type: CC = Cédula de ciudadanía, TI = Tarjeta de identidad, RC = Registro civil, only for athletes (ADR-0036).';

notify pgrst, 'reload schema';
