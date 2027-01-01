# The record of changes (phase 1)

The app kept who changed what since the first day, and nobody could read it. "Auditoría" shows it to the admins. Docs ADR-0036, log L99.

## Specs

- AL1 — From "Configuración", an admin opens "Auditoría": who did what, about whom, when, and the value before and after, last first and in pages.
- AL2 — One step of a person is one entry, although the app writes several rows. The marks of a class are one entry per day. Saving again without changing anything does not show.
- AL3 — Filters by person (who did it or whom it is about), by section of the menu and by day of Bogotá. They live in the address.
- AL4 — Only an admin reads it. The function of the database refuses everybody else.
- AL5 — It never shows more than the admin sees elsewhere: of contact, guardians, emergency and health, only which fields changed; never the reason of a status, of an absence or of a cancelled class.
- AL6 — What the code does not know how to name says "hizo un cambio", without values.
- AL7 — The screen changes nothing of the log. No expiry date and no download.

## Where the rules live

| Rule | Where |
| --- | --- |
| Who reads, steps, sections, hidden repeats, names | migration `20270123100000`, tests `42_audit_viewer` |
| Address and filters | `lib/audit/filters` |
| From a step to words, by theme | `lib/audit/describe`, with `describe-people`, `describe-money` and `describe-academy` |
| Reading and checking what the database answers | `lib/audit/data` |
| Screen | `components/admin/settings/audit-log`, `app/admin/configuracion/auditoria` |
| Finding a person by name or username, shared with "Deportistas" | `lib/people/search` |

## Log

- L1 — A new table with the audit trigger needs its theme and its section in `audit_entries()` and its words in a `describe-*` file. Until then it shows as "hizo un cambio" under "Todas".
- L2 — The server writes some rows without a session (the level of a new athlete) and right after it the row that says who did it. The function leaves the first ones out.
- L3 — The artboard has three sections and no dates; the design brief asks for dates, and the sections are the ones of the menu.
- L4 — With 200,000 rows, grouping everything took 2 s. The function looks at a month first, then a year, then all: 0.2 s.
- L5 — The log keeps for good the reason of a status, an absence and a cancelled class. The screen leaves them out; whether the log should keep them is open (docs, open topics).
