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
| G2 | G2 | inline | — |
| G3 | G3 | inline | — |

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| entrenador alta | "Segundo apellido · Obligatorio" | Optional | ADR-0006 |
| entrenadores | "Ver" on each row | Not shown | The profile has no artboard (ADR-0030) |
| entrenadores | "Porras" | Only disciplines of real groups | ADR-0023 |

## Log

- L1 — Owner (Dec 29): "De ahora en adelante tu estas a cargo del proyecto, como Softfware Engineer y Product owner, y Forware Deploy Engineer , arranquemos a trabajar."
- L2 — G1: `createAthlete` was split so both roles share `src/lib/accounts/provision-account.ts` (username, Auth user, profile, rollback, audit) and `identity-schema.ts`; the athlete tests pass unchanged. Copy without artboard: credentials card "Entrenador creado", "Entrega el usuario y la contraseña a la entrenadora.", "Entrega las credenciales por un canal seguro.", "Volver a entrenadores"; duplicate "Ya existe una cuenta con este tipo y número de documento." (the document may be an athlete's); errors "No pudimos crear el entrenador. Inténtalo de nuevo." and "No tienes permiso para crear entrenadores."; status "Activo / Inactivo / Retirado" (the artboard genders it per person, which the system does not know).

## Open questions (owner)

- Deactivating a coach who still has groups: the artboard says "Tiene 2 grupos asignados. Quedarán sin entrenador.", but `groups.coach_id` is required (design review R2.4).
- Coach profile: needs an artboard.
