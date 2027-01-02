# Personalized classes: she books the date, the admin assigns the coach (phase 1)

An athlete chooses the day and the hour in a calendar of the academy, and an admin says later who gives the class. Docs ADR-0038 (source of truth), 0010, 0036 and 0039, log L109, and the "Admin · calendario", "agendar" and "Deportista · creditos | detalle" artboards. It replaces the choice of the coach of `personalized-classes.md`.

## Specs

- B1 — Athlete: "Clases personalizadas" opens with what she paid and what is left to book. The calendar has this month and the next one; each hour says if it is free, "Lleno" or hers, and which groups train then, as information.
- B2 — Limit per hour: `personalized_max_per_hour`, 3 at first, in "Configuración". An admin goes over it after a warning; lowering it cancels nothing.
- B3 — Admin: a class opens with the list of coaches and what each one has then. Only another personalized class stops the choice. The ones without a coach go first in "Personalizados" and have a note in "Inicio".
- B4 — A class without a coach shows "Entrenador por asignar" to everybody: lists, calendars, reminders, the copy without signal and "Auditoría".
- B5 — A coach who cannot give a class any more leaves it, and the class waits for another one. Only the academy closing, or another class of the athlete, cancels it.

## Where the rules live

| Rule | Where |
| --- | --- |
| Hours she can book | `personalized_hours`, read by `bookable_calendar` and checked again by `personalized_hour_problem` |
| The last place, two at a time | `lock_agenda()` before counting; the second one gets `full` |
| Same athlete or same coach twice | Exclusion constraints of `personalized_classes`; a null coach never clashes |
| What a coach has at an hour | `personalized_coach_at`, for `class_coaches`, `assign_personalized_coach` and moving a class |
| Two admins at once | `p_was`: the coach the admin saw. Another one answers `changed` |
| What the admin knew when assigning | `coach_despite`: a later change of hours asks again only for what is new |
| Classes that lose their coach | `agenda_without_coach` and `settle_misfits`; in the answers, `keepsClass` |
| Notices of the admins | `personalized_to_assign`, again a day before (`queue_unassigned_reminders`), and `personalized_moved` |
| The calendar on the screen | `src/lib/personalized/calendar.ts` (rules) and `booking-month.tsx` (ARIA grid) |

## Going to production

The migrations go first and the version in production keeps working with them: `bookable_hours`, `book_personalized_class`, `move_personalized_class` and the five-argument call of `save_academy_rules` still answer the same. Booking with the earlier version still assigns the coach she chose.

- The earlier version cannot read a class without a coach. None exists until somebody books with the new one, or an admin takes hours from a coach between the migration and the deploy. Going back to the earlier version needs a coach in every coming class first.
- Nothing kept on the devices changed its shape: the copy without signal keeps words.

## Log

- L1 — Migrations `20270201100000` (kinds of notice, apart because a new enum value cannot be used in its own transaction) and `20270201110000`. Booked classes keep their coach.
- L2 — No new libraries: the calendar is a table with the grid pattern of the ARIA Authoring Practices.
- L3 — Verification: lint, typecheck, unit and pgTAP tests (51), build, and a walk of the built app in WebKit as the three roles, with axe at 320, 390, 834 and 1280 px, 16 races for the last place, a double submit, and each skeleton against its screen. `e2e/personalized.spec.ts` and `e2e/coach-leave.spec.ts` follow the new rule and run in CI.

## Pending

- Drop `bookable_hours`, `personalized_slots`, `personalized_slot_problem`, `book_personalized_class` and `move_personalized_class` in a later migration.
- Seen on no real phone yet.
