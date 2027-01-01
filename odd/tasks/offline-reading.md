# Reading without signal (phase 1)

Without signal only "Asistencia" opened. Now each role reads its next classes, and the athlete her plan. Docs ADR-0027, log L103. The artboards "Sistema · offline" draw the screen with nothing kept; what a copy holds has no artboard and uses the cards of "Inicio".

## Specs

- O1 — Any screen opened without signal leads to "Sin conexión" of the role, which says the date of its data and which screen needs a connection.
- O2 — It holds the classes from today to the Sunday of next week and, for the athlete, her plan. Past classes leave it as the hours go by.
- O3 — Never in a copy: money, documents, receipts, signatures, contacts, health, and the reason of a change.
- O4 — A screen that is open says since when there is no signal, and asks for its data again when it returns. "Sin conexión" goes by itself to the wanted screen.
- O5 — The copies go when she signs out, also without signal, on the login, without a session, with a deactivated account, when another person signs in, and after 7 days.
- O6 — Nothing is kept until the first login is finished.
- O7 — An error of the server never takes the place of a copy.
- O8 — "Asistencia" and the notices of the phone work as before.

## Where the rules live

| Rule | Where |
| --- | --- |
| What a copy holds | `lib/offline/summary`, `lib/offline/data` |
| Which pages are kept, the same in the worker and the app | `lib/offline/paths`, `public/sw.js`; `service-worker.test` compares both |
| When a copy is used, too old or deleted | `public/sw.js` |
| The answer of the app is the only proof of signal | `lib/offline/signal` |
| The words on the screens | `components/offline` |

## Decisions where the docs are silent

| Case | Built | Where |
| --- | --- | --- |
| How long a copy lasts (Owner) | 7 days | `MAX_AGE_MS` |
| Names of athletes on the devices of the staff (Owner) | Yes, as "Asistencia" already did | `lib/offline/summary` |
| How long to wait for a weak signal | 5 s in "Asistencia", 10 s in the others | `public/sw.js` |
| `experimental.useOffline` of Next.js | Off: it also queues server actions, and a payment must not be sent later | — |
| Signing out without signal | Deletes the copies and says that the session is still open | `user-menu` |

## Log

- L1 — Owner (Jan 1): docs L103.
- L2 — No migration and no new libraries.
- L3 — When the server failed halfway, the error page replaced the good copy of "Asistencia". `isBroken` keeps the earlier one.
- L4 — Verification: lint, types, unit tests and build pass. The built app was driven against the local Supabase by a simulated phone that runs the real `public/sw.js`, without a browser: the three roles, no signal, a slow one, its return, signing out, another person, a deactivated account, a week later and the first login. `e2e/offline.spec.ts`, with axe, runs in CI. Nobody has seen it on a real phone.

## Pending

- How long a copy lasts, and the names on the devices of the staff (Owner; docs, Open topics).
- A page that starts to arrive and stops halfway keeps its loading state until she opens it again.
