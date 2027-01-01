-- The permission of photos and videos has its own legal documents (owner, L95): one text for the
-- guardian of a minor and another for an adult, so each one signs only hers.
--
-- ADR-0021  Versioned documents: publishing a new version asks everybody again.
-- ADR-0040  They are never part of the terms: they have a yes and a no, and both let her in.
--
-- Alone in its file: a new enum value cannot be used in the transaction that adds it.
alter type public.legal_document_kind add value if not exists 'image_use_minor';
alter type public.legal_document_kind add value if not exists 'image_use_adult';

comment on type public.legal_document_kind is
  'terms and data_policy are accepted on the first login (ADR-0021); image_use_minor and image_use_adult are answered apart, yes or no (ADR-0040).';

notify pgrst, 'reload schema';
