-- Personalized credits: the athlete can undo her own booking (owner, L74).
--
-- ADR-0037  Only a class the academy cancels returns a credit that can be carried to the
--           next month. A class she cancels or moves herself just frees the credit, which
--           still ends with its month.
--
-- Alone in its file: a new enum value cannot be used in the transaction that adds it.
alter type public.credit_entry_kind add value if not exists 'released';

comment on type public.credit_entry_kind is
  'Personalized credits ledger (ADR-0013, ADR-0037): purchased (confirmed payment of the monthly '
  'charge), scheduled (a class is booked), returned (the academy cancelled the class), released (the '
  'booking was undone: the credit is free again and keeps its month), absence_lost (class held, '
  'athlete absent), expired (record written at month close; availability is computed, see '
  'personalized_credit_balance).';

notify pgrst, 'reload schema';
