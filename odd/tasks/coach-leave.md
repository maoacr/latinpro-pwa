# A coach who leaves (phase 1)

The admin could create and edit a coach but not take one out. Docs ADR-0010, ADR-0036 and ADR-0038, log L56 and L80, brief §6.3, and the "entrenador dar de baja", "deportista reactivar" and "grupo borrar" artboards.

## Specs

- B1 — "Dar de baja": a reason of the list of the athletes (L56) and, for each of her groups, the active coach who takes it. She loses the access and her devices, and goes to "Dados de baja" in the list with the reason. Her history stays.
- B2 — The booked personalized classes that are lost are shown before anything changes: hers, and the ones the new coaches have at the hours of the groups they take. Confirmed, the academy cancels them: credits return and the athletes are told (ADR-0038, ADR-0039).
- B3 — "Reactivar": her access and her hours come back; her old groups and cancelled classes do not.
- B4 — "Eliminar": deletes the account and all that is only hers, also the file of her photo. Only without history or groups; if not, the row says why.

## Where the rules live

| Rule | Where |
| --- | --- |
| Reason, groups, classes to confirm; all or nothing | `public.retire_coach()` |
| What is history: a personalized class, also cancelled, or attendance she marked once | `public.coach_deletion_block()` |
| Reason and a coach for every group, on the form | `parseRetireCoach()` in `lib/coaches/leave` |
| Her coming classes are cancelled however her status changes | trigger `profiles_cancel_agenda` (ADR-0038) |

Audit rows: `coach.retired`, `coach.reactivated` and `coach.deleted`, which keeps her name and username.

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| Entrenador dar de baja | "Quedarán sin entrenador." | "Elige quién sigue con cada uno.", a select per group | A group always has an active coach (ADR-0010) |
| Entrenador dar de baja | No reason | "Motivo", required | Owner (L56) |
| Entrenadores | "Inactiva" in the same list | "Dados de baja", apart, with the reason | They are not offered anywhere, and the list stays short |

Without artboard, from pieces of other screens: the rows of "Editar entrenador" that open these screens (athlete's profile), "Reactivar entrenador" ("deportista reactivar") and the confirmation of "Eliminar" ("grupo borrar").

## Decisions where the docs were silent

| Case | Built |
| --- | --- |
| Statuses of a coach | Only active and dado de baja (`retired`); the app never leaves her "inactive" |
| Typed confirmation, as for an athlete | No: nothing is lost, and she can be brought back |
| Nobody else is active | She keeps her groups until there is another coach, or the groups are deleted |
| Telling the new coach that she has a group | Not yet; it goes with the notice of a change of timetable (docs, Open topics) |

## Log

- L1 — Owner (Dec 30): "Otra cosa que me preocupa es el CRUD de los entrenadores, que no se pueda eliminar después de haber sido creado. Eso es bastante básico e importante."
- L2 — The groups change hands in the same step. It was suggested to the owner and is waiting for the answer (docs, Open topics). If it changes, only `retire_coach` and the selects of the form do.
- L3 — Migration `20270104100000_remove_coaches.sql`: functions only, no table changes.
- L4 — Verification: lint, types, unit, pgTAP on a clean database and build pass, and the built app was walked over HTTP as admin and coach. `e2e/coach-leave.spec.ts` was NOT run here (no browser): CI runs it.
