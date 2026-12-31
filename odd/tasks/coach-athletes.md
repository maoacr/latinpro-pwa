# The athletes of a coach (phase 1)

"Deportistas" was in the menu of the coach and opened nothing. Docs ADR-0036 (log L69, L82), ADR-0022 and ADR-0013, brief §5.3, and the "Entrenador · … · deportistas / deportista perfil / deportista salud restringida" artboards. It is made for an accident: who to call and what to know, fast.

## Specs

- D1 — List: who is in one of her groups today, with search and level filter. One tap calls the emergency contact; "Alerta de salud" says that there is something to read, not what.
- D2 — Profile: emergency contact with its call on the first screen, health, groups, attendance of the month and contact. "Asistencia" has her classes of the month, read-only.
- D3 — Access: an athlete of another coach is a 404, the same as an unknown id. No document number (it is the password), photo, payments or paid classes.
- D4 — Health data of minors stays in no cache, address nor log.

## Where the rules live

| Rule | Where |
| --- | --- |
| Whose athlete she is | policies with `coach_teaches_athlete()` (L69); the queries of `lib/coach-athletes/data` ask for the same |
| Attendance for a coach: her groups, without the paid classes | `athlete_attendance()`, migration `20270106100000` |
| What is a health alert | `isReported()` in `lib/coach-athletes/athletes`: only a whole "ninguna", "no", "n/a"… is nothing |
| Nothing kept on the device | `public/sw.js` keeps only "Asistencia"; the pages answer `no-store`; the search runs in the browser |

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| Deportista perfil | Emergency contact last, no call | First, with "Llamar" | An accident |
| Deportista perfil | "Pagos" | Not shown | ADR-0036 |
| Deportista perfil | "Documentos · Por vencer" | Not yet | Its module does not exist, and documents do not expire (ADR-0036) |
| Deportista perfil | No insurer, blood type or contact | Added with the same rows | ADR-0022, ADR-0036 |
| Deportistas | No call nor alert | Phone button and "Alerta de salud" chip | An accident |
| Salud restringida | "Solicitar acceso" | 404 | A coach without permission is not her coach (L69) |

## Pending

- Photos and document number: the owner decides (docs, Open topics).
- Without signal the emergency contact cannot be read: keeping it on the phone would leave health data of minors on it.

## Log

- L1 — Owner (Dec 30), to the offer of this section with the emergency contact and health: "ok, sigamos trabajando".
- L2 — Verification: lint, types, unit, pgTAP on a clean database and build pass, and the built app was walked over HTTP as coach, another coach, admin, athlete and without a session. `e2e/coach-athletes.spec.ts` passes in CI, with axe at 390 and 1440 px. Not tried on a real phone.
