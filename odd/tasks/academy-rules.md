# Rules of the academy in "Configuración" (phase 1)

The last day to pay, the days of a coach to mark a class, the notice for a personalized class and the months a receipt is kept could only be changed in the database. Docs ADR-0036, with ADR-0012, ADR-0013, ADR-0014, ADR-0037 and ADR-0038, log L94. Brief §6.10. No artboard has these fields.

## Specs

- R1 — The admin changes the four rules in one card, each with its limits, what it does and from when.
- R2 — No change alters a charge, a booked class or a receipt that already exists.
- R3 — A new last day to pay starts on day 1 of next month. The month in course keeps its own, for its charges, its reminders and who joins in it.
- R4 — A booked class keeps the notice it was booked with, or gets a shorter one set later. The notice is never under 24 hours.
- R5 — Only what the admin changed is saved, all or nothing, and audited. If the month changed meanwhile, nothing is saved.

## Where the rules live

| Rule | Where |
| --- | --- |
| Limits, the write and the audit | `settings_check_range`, `payment_due_days`, `save_academy_rules()`, migration `20270118100000` |
| Last day to pay of a month | `payment_due_day()`; on the screens, `lib/payments/due-days` |
| Notice of a booked class | `personalized_classes.notice`, `personalized_class_notice()`; the screens read `noticeHours` of each class |
| Date a receipt expires | `payments.receipt_expires_at`, written when it is uploaded (nothing changed) |
| Values offered and their words | `lib/catalog/academy-rules` |

## Log

- L1 — Owner (Dec 31): "Sí, sigue en ese orden".
- L2 — The due date of a monthly charge was computed with the setting of today, so changing it moved the charges already created and the price of who had joined before. The day is now by month.
- L3 — The setting `payment_due_end_day` stays as the day before the first change; `payment_due_start_day` is read by nobody and has no field.
- L4 — Left out: the length of a class (it moves the hours offered and the price is for one hour), the file sizes, the lockout, and the 5 days of a first-month charge.
- L5 — The form keeps only what is touched, so a value another admin saved is never written back.

## Pending

- The job that deletes expired receipts does not exist yet (ADR-0014).
- A mark made without signal and sent after the admin shortened the days can be refused; an admin can still mark it.
