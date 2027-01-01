# Deleting the expired receipts (phase 1)

The admin chooses how many months a receipt is kept (6 to 60), and each receipt saves its date, but nothing deleted it. Docs ADR-0014 and ADR-0028, log L100.

## Specs

- R1 — Only a file past its own date is deleted. A file used twice waits for its last date; without a date it stays.
- R2 — A receipt still "Por confirmar" is never deleted.
- R3 — The payment, its charge, its reference and its history stay as they were.
- R4 — A run that stops halfway is finished by the next one. Running it twice, or two at once, records each deletion once.
- R5 — Where the receipt was, the athlete and the admin read "Comprobante eliminado por antigüedad". A file that fails to open does not say that.
- R6 — It works without the phone notices.

## Where it lives

| Step | Where |
| --- | --- |
| What expired | `expired_receipts()`, migration `20270124100000` |
| The job, minute 43 of every hour | `receipt-retention`, `run_receipt_retention()`, `call_app()` |
| Deleting the files, because Storage only does it through its API | `/api/pagos/limpieza`, `lib/payments/receipt-retention` |
| Recording it, only if the file is gone | `settle_deleted_receipts()`: `payments.receipt_deleted_at`, `payment_events` and `audit_log` |
| Address and secret of the app | `lib/jobs/connect`, when a receipt is submitted or a phone turns its notices on |

## Log

- L1 — Owner (Dec 31): "Sí, sigue en ese orden".
- L2 — A rejected receipt lost its date when another one replaced it in `payments`. Now `payment_events.receipt_expires_at` keeps it. The ones from before wait 60 months, the longest choice.
- L3 — The file goes before its record, the other way around than a document: nobody must read that it was deleted while it is still there.

## Pending

- A receipt uploaded but never sent has no payment and no date, and nothing deletes it.
- The previews have no `CRON_SECRET`: on latin-dev nothing is deleted.
