# Plans, payments and personalized credits (phase 1)

Monthly plans, charges, Bre-B transfers with receipts, admin confirmation and personalized-class credits, following docs ADR-0009, 0012, 0013, 0014, 0034, 0036 and 0037 (source of truth).
Another session builds the admin Paquetes screen and a packages uniqueness migration: never edit packages screens or that migration; only read `packages` / `personalized_tiers`.

## Specs

- S1 — Plan and charge schema (ADR-0009, 0013, 0037): athlete plan selection per month (package + personalized quantity; selection for next month carries over until changed); monthly charge created on day 1 by a pg_cron job (America/Bogota) from the plan in force with prices frozen (package price, personalized priced with the configured unit price and active tiers); personalized credits ledger (bought, scheduled, returned by admin cancellation — rescheduling allowed in the same or next month —, lost on absence); payments with statuses Pendiente → Por confirmar → Confirmado, rejection with reason back to Pendiente, manual payment without receipt flagged and audited; append-only payment events; receipts stored in a private Supabase Storage bucket with metadata and retention (ADR-0014); RLS (athlete own, admin all, coach none for payments); pgTAP tests.
- S2 — Athlete plan selection and "Mi plan" screens from the designs (only packages of her modality/level; personalized toggle + quantity + month total; change applies from next month; cancel scheduled change).
- S3 — Athlete "Pagos" screens (Bre-B keys with copy icon, amount, due day 5, upload receipt with compression, history, rejected state).
- S4 — Admin "Pagos" screens (to-confirm inbox, receipt viewer, confirm, reject with quick reasons, manual payment with warning, filters).
- S5 — Automatic prorated first month (ADR-0037 L59): admin sets discipline, modality, level and group at registration; when an athlete who joined after the due window chooses her first package, the system creates the current-month charge = package price ÷ classes_per_month × remaining sessions of her group's schedule from her join date to month end (capped at classes_per_month), and her plan applies in full from next month; the admin can adjust computed classes/amount with a required reason (audited); replaces the manual amount typed by the admin as the default path (manual charge stays as the adjustment).

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| P1 | S1 | worker | eb882af, df16789, 009bb68 |
| P2 | S2 | worker | c78c7e7 |
| P3 | S3 | worker | — |
| P4 | S4 | worker | — |
| P5 | S5 | worker | — |

## Log

- L1 — Owner: "Respondo a tu pregunta: estoy haciendo solo la pantalla de admin de Paquetes (lista, crear, editar, activar/desactivar) con una migración (la regla de unicidad del catálogo). No estoy tocando personalizados ni la elección de plan de la deportista" (other session) and "Dime tu que puedes hacer sin chocar con el ?".
- L2 — Owner (L59): system computes the first-month amount from the group's schedule and the chosen package; admin sets the group; admin may adjust with reason.
