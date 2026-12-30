# Attendance (phase 1)

Coaches take the attendance of their classes and the admin checks and corrects it, following docs ADR-0013, 0027 and 0036 (source of truth), log L67, brief §5.2, §6.2 and §6.9, and the "Entrenador · … · asistencia", "Admin · … · asistencia" and "deportista ficha asistencia" artboards.

## Specs

- A1 — Coach: from "Asistencia" or a class of her "Agenda" she opens a class, marks "Asiste" or "No asiste", marks everybody present at once and saves. Leaving with changes asks first.
- A2 — Admin: "Asistencia" lists today, yesterday and this week with how many came; a class with nobody marked uses the same list as the coach, a started one is corrected athlete by athlete, with its "Registro de cambios". The profile of an athlete has the "Asistencia" tab.
- A3 — Without signal (ADR-0027): the page opens from the copy of the service worker, marks wait in IndexedDB with their own id, and sync when the connection returns. Last mark made wins; the coach sees who changed hers.
- A4 — Access: `attendance` is read by admins and by the coach of the group (RLS) and written only by `save_attendance()`, which checks role, group, class and dates. Each change is audited.

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| A1-A4 | all | inline | see git log of feat/attendance |

## Decisions where the docs are silent

The safer option, or the one that is easiest to change. "Owner" marks the ones waiting for the owner (docs, Open topics).

| Case | Built | Where |
| --- | --- | --- |
| Days a coach has to mark or correct (Owner) | 7, the day of the class included; the admin has no limit | setting `attendance_coach_days` |
| Classes nobody marked in "Asistencias del mes" (Owner) | Do not count | `athlete-attendance.tsx` |
| Athletes seeing their attendance (Owner) | No | policy of `attendance` |
| Photos in the list (Owner, L66) | No: coaches cannot read them | — |
| Class before its day | Cannot be marked | `save_attendance`, `markWindow` |
| Who is in the list | The athletes of the group on the day of the class; one who left keeps her mark | `attendance_board` |
| When a mark was made | `now() - (sent_at - marked_at)`: only the time elapsed on the device is trusted | `save_attendance` |
| Class marked in part | "Pendiente" until every athlete has a mark | `classState` |
| Deleted group | Its attendance stays with the name of the group; it can no longer be corrected | `attendance.group_id` |
| "Clases tomadas" | Classes she came to, of the classes of the plan she pays that month | `athlete_attendance` |
| Sync through a route, not a server action | A page kept for days must work after a deployment | `/api/asistencia` |
| Names in the kept page | Deleted when the server says there is no session and on the login page | `public/sw.js` |

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| asistencia | Room of the class | Not shown | ADR-0036 |
| Admin · asistencia | No history of changes | "Registro de cambios" with the rows of "Historial de nivel" | Brief §6.9 |
| Entrenador · inicio | "Tomar asistencia" | "Pasar asistencia" in "Agenda" and the "Asistencia" item | The home of the coach is a later task |

## Log

- L1 — Owner (Dec 29), on whether attendance could wait until after the launch: "Desde el primer día".
- L2 — Migration `20261231200000_attendance.sql`, applied only to the local stack. It goes after `20261231180000_profile_photos.sql`, so this branch includes feat/profile-photos.
- L3 — No new libraries: the service worker and the IndexedDB queue are written by hand.
- L4 — Verification: lint, typecheck, 1026 unit tests, 797 pgTAP tests on a database rebuilt from zero, build, and 31 checks over HTTP of the built app against the local Supabase as admin, two coaches, an athlete and without a session. The agent's environment has no browser, so `e2e/attendance.spec.ts` (with axe and the offline case) runs only in CI, and nobody has seen the screens yet.

## Pending

- A field for `attendance_coach_days` in "Configuración".
- Attendance of personalized classes, once they can be scheduled.
- Offline reading of the other pages (ADR-0027).
- Browser Back does not ask about unsaved marks; they stay on the screen while the app is open.
