# Inicio (phase 1)

The home of each role, blank until now, following the design brief §4.1, §5.1 and §6.1, docs ADR-0012, 0013, 0021 and 0036 (source of truth), log L68 and L70, and the "Admin | Entrenador | Deportista · … · inicio [vacio]" artboards.

## Specs

- H1 — Athlete: greeting, next class, every open payment (or the confirmed one of this month) with its state, and the classes of her month with the usage bar. Without a plan, the empty state.
- H2 — Coach: "Hoy", her classes of today in one card per time (L65), each one leading to its attendance; "Pasar asistencia" opens the first class still to be marked. Without classes, the empty state.
- H3 — Admin: four indicators that lead to their section, the note of receipts to confirm, and alerts about athletes that open to say who they are.
- H4 — Access: everything is read with the client of the signed-in user (RLS). `my_class_usage()` gives an athlete only three totals of her own; `athlete_alerts()` answers only to an admin.

## Decisions where the docs are silent

"Owner" marks the ones waiting for the owner (docs, Open topics).

| Case | Built | Where |
| --- | --- | --- |
| A class nobody has marked | Neither taken nor missed: it uses up nothing until someone marks it | `my_class_usage` |
| Taken and missed | "5 de 8 clases tomadas" keeps the artboard; the ones left subtract both, and a line says how many she missed | `usageView` |
| A group she is in but can no longer read (her level changed) | Left out, instead of failing "Inicio" and "Clases" | `listAthleteGroups` |
| What she sees of her attendance (Owner, L67) | Totals of the month, not class by class | `my_class_usage` |
| Next class | The one of today until it ends | `nextClass` |
| Payments of other months | All the open ones, oldest first; the button uploads the oldest | `homePayments` |
| Rejected receipt | "Rechazado" with the reason, as in the payment screen; the payment is still pending | `athlete-home.tsx` |
| Bought personalized classes | Named with the plan; not "sin agendar", because nothing can schedule them yet | `athlete-home.tsx` |
| "Asistencia de hoy" | Who came, of the athletes already marked (L67), with the classes of today below | `todaySummary` |
| Overdue payments | Counted with the read of their list, so both agree | `admin-data.ts` |
| Alerts | Active athletes only, also the ones who never signed in | `athlete_alerts` |
| Load error | `error.tsx` per area: also covers the screens of that area without their own | `src/app/*/error.tsx` |

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| The three | Rooms | Not shown; the group instead | ADR-0036 |
| Admin | Clash in a room; documents about to expire | Not shown | L65, ADR-0036 |
| Entrenador | One list of classes | One card per time | L65 |
| Entrenador | "Entrenadora" | Only the disciplines of her classes today | The app does not know how to call each person |
| Entrenador · vacio | Title "Inicio" | "Hoy", as with classes | The title comes from the route |
| Deportista | "Ver detalle" of the class | Not shown | The class detail does not exist yet |
| Deportista | Missing document; notifications off | Not shown | Not built yet |

## Log

- L1 — Migration `20261231220000_home_summaries.sql`, applied only to the local stack. It goes after `20261231200000_attendance.sql`, so this branch sits on feat/attendance.
- L2 — No new libraries. `ClassHours` and `ProgressBar` come out of the attendance screens, which use them too. `isOverdue` and the new line of the payment card share `dueDay`.
- L3 — Verification: lint, typecheck, 1077 unit tests, 821 pgTAP tests on a database rebuilt from zero, build, and the built app read over HTTP as admin, coach and two athletes with every payment state. The agent's environment has no browser, so `e2e/home.spec.ts` (with axe at 390 and 1440 px) runs only in CI, and nobody has seen the screens yet.
- L4 — Owner (docs L70): a missed group class uses up one of the month. Migration `20261231234500_missed_group_classes.sql` adds `missedClasses`; `20261231220000` was already on latin-dev. In CI, the first run found that `/deportista` and `/deportista/clases` failed for an athlete whose group no longer matches her enrollments.

## Pending

- The usage bar of the "mi plan" artboard, now that attendance exists.
- Documents, personalized classes with a date and the notifications notice, once they are built.
