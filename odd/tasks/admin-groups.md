# Admin: coaches, groups and schedules (phase 1)

Admin screens that P5 (prorated first month, `payments.md` S5) needs, following docs ADR-0006, 0008, 0009, 0010, 0023, 0026, 0030, 0031 and 0036 (source of truth), brief §6.3 and §6.5, and the "Admin · … · entrenadores / entrenador alta / horarios / grupo nuevo / grupo borrar" and "Componentes · calendario" artboards.

`groups.coach_id` is required and must be an active coach, so coaches come first.

## Specs

- G1 — Coaches: list (discipline, number of groups, status; empty, loading and error states) and creation with the same identity fields as an athlete (ADR-0006), always an adult, with the credentials card shown once and a `coach.created` audit row. Out of scope: coach profile ("Ver"; no artboard, ADR-0030) and "Dar de baja" (open question below).
- G2 — Groups: create, edit and delete. Fields: name (designed, "Obligatorio"), discipline (active only), modality, level (competitive only), coach (active only) and one or more weekly slots. The group and its slots are saved in one transaction by the RPC `save_group`. Deleting asks for the designed confirmation with the number of athletes.
- G3 — Schedules: "Grupos y horarios" with the designed day filter and rows, the designed "Semana" calendar on desktop, and the clash warning when a coach has two overlapping classes. The warning does not block saving (brief §6.5 "schedule clash (warning)").

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| G1 | G1 | inline | see git log of feat/admin-coaches |
| G2 | G2 | inline | see git log of feat/admin-groups |
| G3 | G3 | inline | see git log of feat/admin-schedules |

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| entrenador alta | "Segundo apellido · Obligatorio" | Optional | ADR-0006 |
| entrenadores | "Ver" on each row | Not shown | The profile has no artboard (ADR-0030) |
| entrenadores | "Porras" | Only disciplines of real groups | ADR-0023 |
| horarios, grupo nuevo | Rooms ("Sala principal", "Sala 2") | No rooms; the row shows level, coach and end time | ADR-0036 |
| grupo nuevo | "Disciplina · Porras" | Active disciplines only | ADR-0008, ADR-0023 |
| grupo nuevo | No modality or level | Both asked; level only for competitive | ADR-0009, ADR-0010 |
| grupo nuevo | One day, start time only | One or more weekdays, each with start and end time | ADR-0010; `schedules.ends_at` is required |
| horarios, grupo nuevo | Clash by room; blocks "Guardar grupo" | Clash by coach; warns and does not block | ADR-0036 (no rooms), brief §6.5 |
| horarios (desktop) | Day view only | Day view plus the "Componentes · calendario · Semana" calendar, seven columns, no dates | Brief §6.5 "weekly view of all groups" |
| horarios | Lun-Vie | Lun-Dom | ADR-0010 sets no closed days; `schedules.weekday` is 1-7 |
| grupo nuevo | "Guardar grupo" disabled while something is missing | Always enabled, with the error summary | Brief (form rules), as in the other forms |

## Log

- L1 — Owner (Dec 29): "De ahora en adelante tu estas a cargo del proyecto, como Softfware Engineer y Product owner, y Forware Deploy Engineer , arranquemos a trabajar."
- L2 — G1: `createAthlete` was split so both roles share `src/lib/accounts/provision-account.ts` (username, Auth user, profile, rollback, audit) and `identity-schema.ts`; the athlete tests pass unchanged. Copy without artboard: credentials card "Entrenador creado", "Entrega el usuario y la contraseña a la entrenadora.", "Entrega las credenciales por un canal seguro.", "Volver a entrenadores"; duplicate "Ya existe una cuenta con este tipo y número de documento." (the document may be an athlete's); errors "No pudimos crear el entrenador. Inténtalo de nuevo." and "No tienes permiso para crear entrenadores."; status "Activo / Inactivo / Retirado" (the artboard genders it per person, which the system does not know).
- L3 — G2: migration `20261230120000_groups_name_and_save.sql` (only applied to the local stack; the owner applies it to latin-dev and, once merged, to latin-prod before deploying). It adds `groups.name`, `save_group` and a fix found while testing the delete: `monthly_charges_frozen` refused the "on delete set null" of `group_id`, so a group with a first-month charge could never be deleted. Seven pgTAP inserts now pass a name.
- L4 — G2: the number of athletes in "¿Borrar el grupo…?" counts active athletes enrolled in the group's discipline, modality and level, which is how RLS relates athletes and groups today. When P5 assigns a group to each athlete, `countGroupAthletes` should count memberships instead.
- L5 — G2: copy without artboard: "Editar grupo", "Editar", "Borrar grupo" (opens the designed dialog), "Días", "Hora de fin", "Hasta las 17:30", "No hay clases este día.", the 0 and 1 athlete variants of the dialog, and the validation and error messages in `src/lib/groups/schema.ts`. With no active coach, "Nuevo grupo" shows the designed "Aún no hay entrenadores".
- L6 — G3: copy adapted from the artboards without the room: "Choque: Laura Pérez tiene dos clases a las 19:00 este día. Revisa el horario." and "Choque: Laura Pérez tiene otra clase a las 19:00 el miércoles. Revisa la hora o el entrenador." ("Revisa" instead of "Cambia … antes de guardar", because it does not block). In the week calendar a clash also says "Choque", so it does not rely on color (WCAG 1.4.1).
- L7 — Verification: lint, typecheck, unit, pgTAP and build pass, and the built app was checked over HTTP against the local Supabase (pages and server actions as admin, coach and athlete). The Playwright specs `admin-coaches` and `admin-groups` are written but have NOT been run: the agent's environment has no browser. Run them on a machine with Chromium before merging.

## Open questions (owner)

- Deactivating a coach who still has groups: the artboard says "Tiene 2 grupos asignados. Quedarán sin entrenador.", but `groups.coach_id` is required (design review R2.4).
- Coach profile: needs an artboard.
- A clash only warns. Should it block saving, as the artboard draws it?
- For P5: changing the discipline, modality or level of a group leaves its memberships as they are.
