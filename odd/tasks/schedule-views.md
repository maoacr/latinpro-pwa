# The week of the three roles (phase 1)

Each role sees all its time in one place. Docs ADR-0010, ADR-0036 and ADR-0038, log L76, brief §4.2, §5.4 and §6.5, and the "horarios", "agenda", "mis clases", "mis clases vacio", "clase detalle" and "calendario" artboards.

## Specs

- A1 — Admin, "Horarios": one calendar with the groups, the personalized classes, the closures and extra hours of the academy, the cancelled classes and the make-ups. On desktop the whole week and under it the chosen day; on phones and tablets a day at a time.
- C1 — Coach, "Agenda › Mis horas": her usual week, her special dates and the dates of the academy, read-only.
- C2 — Coach, "Agenda": the same calendar with her classes of this week.
- D1 — Athlete, "Mis clases": "Lista" and "Semana", and "Todas", "Grupales" and "Personalizadas".
- D2 — Athlete, detail of a group class: when, with whom, why it was cancelled and what comes instead.

## Where the rules live

| Rule | Where |
| --- | --- |
| What happens on a date | `weekAgenda()` in `lib/schedule/agenda`, with the rules of `public.attendance_classes` |
| Which weeks there are | `parseWeek()`: from this week to the last one with bookable days (62 days) |
| What "Mis clases" shows | `parseMyClasses()`: it lives in the address, and the detail comes back to it |
| Who reads the hours of a coach | RLS of `weekly_hours` and `hours_exceptions`: her own, and the ones of the academy |
| Name of the coach for an athlete | `my_group_coaches()`: only the name, only of the groups she is in today |

## Decisions where the docs were silent

| Case | Built |
| --- | --- |
| Past weeks | Not shown: the timetable keeps no history, so they would show classes that never happened |
| Cancelled personalized classes | Not in the calendar, their hour is free again; they stay in "Cambios" and in their lists |
| Group and personalized classes at the same hours | Two cards, the group first |
| A group created after a closure | Its class of that date shows as cancelled, without a make-up |
| Every group of an hour cancelled | The calendar says "Cancelada" once |
| Attendance in the detail | Not shown: athletes do not see it yet |

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| Calendario, agenda | Monday to Friday | The seven days | The academy trains on Saturday (L65) |
| Calendario · móvil | "Lun 9" in one line | The number under the day | Seven days in 390 px |
| Horarios, clase detalle | Room, clash notes | Not shown | ADR-0036, L65 |
| Clase detalle | Title with the group, "Cargado por el club" | "Clase de grupo" and the name in the card, without the tag | Same as the detail of a personalized class |
| — | No artboard for "Mis horas", for changing the week or for closures inside the calendar | Rows, cards, notes and round buttons of the other screens | ADR-0030 |

## Log

- L1 — One migration, `20270102100000_my_group_coaches.sql`, applied only to the local stack.
- L2 — `lib/groups/blocks` keeps only words: the cards by hour moved to `lib/schedule/agenda`, with dates.
- L3 — No new libraries. The agent's environment has no browser: `e2e/schedule-views.spec.ts` (axe and alignment at 390, 768 and 1440) runs only in CI.
