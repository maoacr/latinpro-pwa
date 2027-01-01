-- "Autorización de fotos y videos" is a legal document of its own (owner, L95).
--
-- ADR-0021  Versioned documents: publishing a new version asks everybody again.
-- ADR-0040  It is never part of the terms: it has a yes and a no, and both let her in.
--
-- Alone in its file: a new enum value cannot be used in the transaction that adds it.
alter type public.legal_document_kind add value if not exists 'image_use';

comment on type public.legal_document_kind is
  'terms and data_policy are accepted on the first login (ADR-0021); image_use is answered apart, yes or no (ADR-0040).';

notify pgrst, 'reload schema';
