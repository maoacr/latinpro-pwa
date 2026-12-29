# Plans, payments and personalized credits (phase 1)

Monthly plans, charges, Bre-B transfers with receipts, admin confirmation and personalized-class credits, following docs ADR-0009, 0012, 0013, 0014, 0034, 0036 and 0037 (source of truth).
Another session builds the admin Paquetes screen and a packages uniqueness migration: never edit packages screens or that migration; only read `packages` / `personalized_tiers`.

## Specs

- S1 — Plan and charge schema (ADR-0009, 0013, 0037): athlete plan selection per month (package + personalized quantity; selection for next month carries over until changed); monthly charge created on day 1 by a pg_cron job (America/Bogota) from the plan in force with prices frozen (package price, personalized priced with the configured unit price and active tiers); personalized credits ledger (bought, scheduled, returned by admin cancellation — rescheduling allowed in the same or next month —, lost on absence); payments with statuses Pendiente → Por confirmar → Confirmado, rejection with reason back to Pendiente, manual payment without receipt flagged and audited; append-only payment events; receipts stored in a private Supabase Storage bucket with metadata and retention (ADR-0014); RLS (athlete own, admin all, coach none for payments); pgTAP tests.
- S2 — Athlete plan selection and "Mi plan" screens from the designs (only packages of her modality/level; personalized toggle + quantity + month total; change applies from next month; cancel scheduled change).
- S3 — Athlete "Pagos" screens (Bre-B keys with copy icon, amount, due day 5, upload receipt with compression, history, rejected state). L60 (docs ADR-0034): receipt upload adds optional "Fecha del pago" and "Referencia de la transferencia" stored with the payment (migration); each Bre-B key gets an optional admin-set account holder ("Titular") shown with its own copy button when present; "Contactar a la academia" on a rejected payment opens the academy WhatsApp from settings; "Vencido" is a display label only for a pending payment past the due day (setting `payment_due_end_day`, America/Bogota) with no submitted receipt.
- S4 — Admin "Pagos" screens (to-confirm inbox, receipt viewer, confirm, reject with quick reasons, manual payment with warning, filters).
- S5 — Automatic prorated first month (ADR-0037 L59): admin sets discipline, modality, level and group at registration; when an athlete who joined after the due window chooses her first package, the system creates the current-month charge = package price ÷ classes_per_month × remaining sessions of her group's schedule from her join date to month end (capped at classes_per_month), and her plan applies in full from next month; the admin can adjust computed classes/amount with a required reason (audited); replaces the manual amount typed by the admin as the default path (manual charge stays as the adjustment).

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| P1 | S1 | worker | eb882af, df16789, 009bb68 |
| P2 | S2 | worker | c78c7e7 |
| P3 | S3 | inline (writer bootstrap unavailable: session root is not a Git repo) | 8f3c0ee, 7d6613d, 1c4409e, 3181456, ff587ca |
| P4 | S4 | worker | — |
| P5 | S5 | worker | — |

## Log

- L1 — Owner: "Respondo a tu pregunta: estoy haciendo solo la pantalla de admin de Paquetes (lista, crear, editar, activar/desactivar) con una migración (la regla de unicidad del catálogo). No estoy tocando personalizados ni la elección de plan de la deportista" (other session) and "Dime tu que puedes hacer sin chocar con el ?".
- L2 — Owner (L59): system computes the first-month amount from the group's schedule and the chosen package; admin sets the group; admin may adjust with reason.
- L3 — Owner (L60), verbatim choices: "Fecha del pago" y "Referencia de la transferencia" — "Agregarlas como opcionales (migración)"; "Titular" — "Agregar titular a cada llave"; "Contactar a la academia" — "WhatsApp de la academia"; "Vencido" — "a que se refeeriria con vencido ?" → "Sí, solo como etiqueta".
- L4 — Design evidence: the design bundle is not greppable; P3 uses the mobile screenshots `/tmp/latinpro-mob-design-Deportista-movil-pagos*.png` (pagos, pagos-bre-b, pagos-subir-comprobante, pagos-historial, pagos-rechazado, pagos-detalle, pagos-vacio); athlete screens are identical across widths except navigation (odd/design/phase1-design-review.md:14). ADR overrides from phase1-design-review.md: "Confirmado" not "Pagado"; rejection returns to Pendiente with the reason visible (the "Rechazados" history tab comes from payment_events); every active key with label and its own copy button.
- L5 — P3 slice boundary: 8f3c0ee (migration, pgTAP, types; Risk: item 2, SECURITY DEFINER overload + receipts uploads) is its own commit; 7d6613d (screens, ~1,970 lines incl. tests) exceeds the ~400-line slice — delivery shape (single PR or chained PRs split screens/e2e) is the owner's choice when publishing. Migration applied only to local Supabase; latin-dev pending owner OK.
- L6 — Owner: apply the migration to latin-dev ("Sí, aplicala"), "Push y PRs encadenados" (PR #1 schema, PR #2 screens), WhatsApp contact "Alcanza así" (constant in src/lib/site.ts, not a setting). latin-dev push blocked for the agent: SUPABASE_DB_URL lives in a dot-env file agents cannot read; owner runs it.
- L7 — Native review (lineage review-a76e9aff2537a9e9, 3 runs on claude-opus-5-5) approved with 8 informational WARNINGs; owner chose "Corregir todo, incluidos los archivos huérfanos": 3181456 checks image size after compression, rejects future dates client-side, discards unlinked uploads server-side (service role, own folder, unreferenced only), signs receipt links on open (/deportista/pagos/[mes]/recibo), logs signed-URL failures, adds pgTAP negatives for the 4-arg RPC. Copy without artboard: "La fecha del pago no puede ser posterior a hoy."
- L8 — Delta review (lineage review-a7d0d640a6819b5b, approved, 3 runs) found that discarding only checked payments.receipt_path, so a rejected receipt kept only in payment_events could be deleted. ff587ca: discard also checks payment_events, runs only inside the failed submission's own server action (client discard and the public discard action removed to avoid racing an in-flight submission; a dropped connection may leave an orphan), detail hides the receipt when the object is gone, e2e asserts recibo 404s. R1-002 (non-atomic check/remove) remains advisory.
- L9 — Owner applied migration 20261230090000_payment_receipt_details to latin-dev ("ya quedo"); privilege check on latin-dev: authenticated = t, anon = f (as expected).
