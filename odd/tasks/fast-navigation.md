# Fast navigation (docs ADR-0041, log L106)

The owner: changing view felt very slow, with no skeleton and no answer to the tap. And whoever changes a screen later has
to change its skeleton, its cache and what the device keeps.

## Specs

- N1 — Each tap is answered at once: the skeleton of the screen, or the link marked with the bar of the shell when there is
  something to wait for (a filter, a tab, another day).
- N2 — The data of a page is asked for while the session is checked, and all at once. The check still decides what shows.
- N3 — What a link asks for ahead of the tap is the skeleton, without a request to Supabase and without data.
- N4 — The heavy reads of the database answer the same, sooner (20270129100000).
- N5 — "Confirmados" and "Rechazados" of "Pagos" come by parts, newest first. Without a limit, the API cut them at a thousand.
- N6 — What goes with a screen is kept up by tests: skeletons, cache, what the device keeps, marks of earlier versions.

## Checks

| What | Where |
| --- | --- |
| The session decides, whatever arrives first | `src/lib/auth/verified-user.test.ts`, `role-session.test.ts` |
| The proxy skips only the skeletons | `src/proxy.test.ts`, `e2e/skeletons.spec.ts` |
| Every private page has a skeleton with its shape | `src/components/loading/skeletons.test.tsx`, `e2e/skeletons.spec.ts` |
| The link and the page say that something is on its way | `src/components/navigation/navigation.test.tsx`, `e2e/skeletons.spec.ts` |
| Nothing else is kept on the device or cached | `src/lib/device/kept.test.ts` |
| Marks of an earlier version are still sent | `src/lib/attendance/stored-marks.test.ts`, `src/app/api/asistencia/route.test.ts` |
| The board and who may call each function | `supabase/tests/49_faster_reads.sql`, with 18, 22 and 23 |

Not built, for the owner to decide: see the open topics of the docs (L106).
