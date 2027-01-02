# Hours, closures and personalized classes (phase 1)

The admin sets when the academy opens and when each coach works; an athlete books her own personalized classes inside those hours. Since L109 she books only the day and the hour, and an admin assigns the coach: see `book-by-date.md`, which wins where the two differ. Docs ADR-0038 (source of truth), 0010, 0013 and 0037, log L74 and L75, brief §4.1, §4.2, §6.5 and §6.6, and the "agendar", "cancelar", "ficha", "sin creditos", "creditos" and "detalle" artboards.

## Specs

- H1 — Hours of the academy: "Horarios › Horario de la academia" has the usual week, closures and extra hours by date, the next holidays and the classes to be made up. A group outside the hours is not saved.
- H2 — Hours of a coach: the ones of the academy, without loading them (L81). "Entrenadores › Horario" shows them, and the admin can give her hours of her own or take her out.
- H3 — Changes that take classes away: every one answers first what it affects; the admin confirms exactly that list, and decides whether the group classes are made up.
- P1 — Athlete: books, moves and cancels up to 24 hours before, from "Inicio", "Mis clases" and "Clases personalizadas".
- P2 — Admin: "Personalizados" and the tab of the profile; books, moves, cancels with a reason and marks.
- P3 — Coach: sees them in "Hoy" and "Agenda" and marks them.
- P4 — Cancelled classes, with their reason and make-up, go first in the screens of athletes and coaches.

## Where the rules live

| Rule | Where |
| --- | --- |
| Open hours of a day | `day_hours(coach, date)`; closures and extra hours over the usual week |
| Free hours | `personalized_slots`, read by `bookable_hours` and checked again by `book_…` and `move_…` |
| Two athletes, one hour | Exclusion constraints of `personalized_classes`; the second one gets `unavailable` |
| Notice of 24 hours | `personalized_limit()`, with setting `personalized_notice_hours`. An approval step would go here |
| Credits | `personalized_credit_balance`; `released` (she cancels) keeps the month, `returned` (the academy) also serves the next one |
| What a change affects | `agenda_misfits` and `settle_misfits`, under one lock with the bookings |
| Which group classes exist | `attendance_classes`: without cancelled ones, with make-ups, and the month each one counts in |

## Decisions where the docs were silent

| Case | Built |
| --- | --- |
| Hours offered | One after another from each opening, not every half hour |
| Coach without hours of her own | Follows the academy each day (L81): `day_hours()` reads it, nothing is copied |
| Coach who takes no personalized classes | Not offered; the list of coaches says so |
| New bookings between the question and the answer | The app asks again with the new list |
| Change of the usual hours | Does not cancel group classes; lists the groups left outside |
| Returned class in the counters | Once, though it serves two months (`personalized_bookable`) |
| Attendance of a personalized class | Online only: it is not in the offline queue |

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| Admin · personalizados | Plans with a fixed price | The classes, and who still has to book | ADR-0013: the plan lives in "Mi plan" |
| Admin · agendar | Free date and time | Only the free ones | ADR-0038 |
| Deportista · creditos | "La academia te asignará fecha y hora" | "Agendar clase" | L74 |
| Deportista · detalle | Room | Not shown | ADR-0036 |
| — | No artboard for hours, closures or make-ups | Fields, rows and sheets of the other admin screens | ADR-0030 |

## Log

- L1 — Four migrations, `20270101100000` to `20270101130000`, applied only to the local stack. `save_group` now answers `{status}` and takes the confirmed classes.
- L2 — No new libraries. The holidays are computed (`src/lib/hours/holidays.ts`) and tested against the 19 of 2027.
- L3 — Verification: lint, typecheck, unit and pgTAP tests, build, and the main flows over HTTP of the built app as admin, coach and athletes. The agent's environment has no browser, so `e2e/personalized.spec.ts` (with axe) runs only in CI.
- L4 — Coaches follow the academy (docs L81): migration `20270105100000`. In `save_weekly_hours()` null hours mean the academy, none mean no personalized classes, and a list means her own. Verified like L3, with pictures of a print renderer.

## Pending

- Web Push and the notifications center: until then a cancellation is read when opening the app.
- The first-month charge does not subtract closed days (docs, Open topics).
