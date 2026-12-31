# Correcting an ID document (phase 1)

A mistyped document could not be corrected, nor could an athlete go from RC to TI, because the number is also the password. Docs ADR-0006, ADR-0007 and ADR-0036, log L66, L83 and L86.

## Specs

- D1 — The admin opens "Corregir documento" from the athlete's "Datos" or the coach's "Acceso", sees the current document and changes the type, the number or both.
- D2 — She confirms with the document before and after, and what happens with the password. With a new number, the credentials card of the registration follows.
- D3 — A new number: the password follows it, the open sessions end and the failed attempts stop counting. Only the type: nothing else changes.
- D4 — No failure leaves one number in `profiles` and another as the password.

## Where the rules live

| Rule | Where |
| --- | --- |
| Document, password, sessions, attempts and audit; all or nothing | `public.correct_document()` |
| Nobody changes the document in any other way through the API | trigger `profiles_guard_protected_columns` |
| Cleared attempts do not count, for the username and the IP | `fetchRecentAttempts()`, `login_attempts.cleared_at` |
| Types of each role, digits and length | `lib/accounts/document`, with the schema of the registration |

Audit rows: `athlete.document_corrected` and `coach.document_corrected`, with the types and whether the number changed. Never a number.

## Log

- L1 — Owner (Dec 30): "Sí, empieza".
- L2 — One transaction instead of the Auth API with a compensation: `auth.users` is in the same database and `delete_coach()` already writes there. The migration stops if the project does not grant it.
- L3 — Release: `login` reads `cleared_at` and fails closed, so nobody signs in between the deploy and the migration. Run the migration right after the merge.
- L4 — Verification: lint, types, unit, pgTAP on a clean database and build pass, and the built app was walked over HTTP with the real Supabase Auth (old and new password, sessions, lock). `e2e/correct-document.spec.ts` was NOT run here (no browser): CI runs it.
