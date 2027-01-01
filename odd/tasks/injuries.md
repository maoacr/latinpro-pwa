# Injuries with a name and a date (phase 1)

"Condiciones o lesiones" was one open text, so a coach could not tell how long ago an injury was. Docs ADR-0022, ADR-0035 and ADR-0036, log L104. The artboard "Primer ingreso · … · salud" has the open text; the switch has none, and is the one of the app (`ui/switch`).

## Specs

- I1 — Two questions, injuries and medical conditions, each with a switch that starts off. The step goes on without touching it, and off is never kept nor read as a "no".
- I2 — The switch of the injuries asks for a list: the name, the month and the year of each one, and the day if she knows it. "No lo recuerdo" is an answer for the month. Up to 20.
- I3 — No date is in the future nor before she was born, compared as far as she remembers.
- I4 — The old text is never sorted by the app. It stays, and everybody reads it as before, until she says "Es una lesión", "Es una condición médica" or "Quitar el texto".
- I5 — The same form in the first login and in "Mi cuenta". Turning a switch off over something written says that it will be deleted.
- I6 — The coach and the admin read each injury with its date and how long ago it was, the most recent first. Without any, they read "Ninguna reportada". Any injury is a health alert.
- I7 — The audit says "lesiones" or "condiciones médicas", never what they say.

## Where the rules live

| Rule | Where |
| --- | --- |
| What an injury is, its dates and the limit of 20 | `health_data_check_injuries()`, migration `20270128100000`, and `lib/health/injuries` |
| Who writes and reads, audit and deletion | The policies, the trigger and the cascade that `health_data` already had |
| A switch that is on asks for its details | `healthSchema` in `lib/onboarding/schema` |
| What is a health alert | `lib/health/health-data` |
| Fields | `components/onboarding/health-fields`, `components/onboarding/injury-fields`, `components/forms/switch-field` |
| How it reads | `components/coach-athletes/health-card` |

## Log

- L1 — Owner (Jan 1): docs L104.
- L2 — The injuries are one `jsonb` column and not a table: they are always read and saved whole with the row, so the policies, the audit, the conflict check and the deletion are the ones that already existed, and a save is all or nothing.
- L3 — `conditions` keeps its name and holds only the old text. The version in production can keep writing it between the migration and the deployment.
- L4 — Found on the way: in the first login, writing one letter in a field with an error moved the focus to the summary, which closes the keyboard of a phone. Fixed in the data steps. `terms-form` and the admin's `athlete-form` were fixed with L102.
- L5 — Verification: lint, types, unit tests, all the pgTAP tests on a database rebuilt from zero and build pass. The built app was driven against the local Supabase, with the client code of Next.js and no browser: first login, old text, a later injury, two windows, the coach, another coach and the admin. The browser cases, with axe, are in `e2e/onboarding`, `e2e/my-account` and `e2e/coach-athletes`, and run in CI.
- L6 — Owner (Jan 1): a switch as the ones of Apple instead of the two boxes, "Sí" and "No". As nothing tells "no" from "not touched" any more, `has_medical_conditions` went away and no injuries are null.

## Pending

- Whether an injury that healed long ago should still count as an alert (Owner; docs, Open topics).
- A real phone.
