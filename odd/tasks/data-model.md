# Data model and identity (phase 1)

Supabase schema, RLS and core domain logic for phase 1, following the docs ADRs (source of truth) and the ERD proposed on 2026-12-27.
Migrations are written and tested first; they are applied to latin-dev only with owner OK, and to latin-prod only after dev (ADR-0020).

## Specs

- S1 — Username generator (ADR-0006): `firstname + firstsurname + first letter of second surname`; lowercase, no accents, ñ→n, no spaces (María José De la Cruz Peña → `mariadelacruzp`); collisions: 1) append more letters of the second surname; 2) when exhausted or no second surname, numeric suffix from 2 (`mariagomezperez2`, `mariagomez2`).
- S2 — Identity migration: `profiles` 1:1 with `auth.users` (role admin|coach|athlete, username unique, names, doc_type CC|TI + doc_number unique per type, is_minor default true for athletes, status active|inactive|retired + reason) with RLS: a user reads/updates only her own row; admins read/write all; nobody can change their own role, username or document. Internal never-shown email per account on a reserved domain (ADR-0015, ADR-0036).
- S3 — Bootstrap first admin script (owner request): run once per environment with the service role key, creates the Supabase Auth user (internal email, password = document number, email confirmed) and its `profiles` row with role admin, prints the generated username, never logs the password, refuses to run if an admin already exists.
- S4 — Real login (ADR-0006, ADR-0007, ADR-0015): the designed `/login` form authenticates against Supabase by mapping username → internal email; session in cookies via `@supabase/ssr`; per-username and per-IP lockout before calling Supabase (default 5 failed attempts → 15 minutes, values in one config module until the settings table exists); every attempt recorded in `login_attempts` (no password stored); generic error "Usuario o contraseña incorrectos.", lockout message with minutes, inactive/retired accounts rejected with the designed inactive message; private routes protected by Next.js middleware/proxy (unauthenticated → `/login`, authenticated on `/login` → home); after login redirect by role to its home route; logout with the designed "Cerrar sesión" confirmation; expired session → designed "sesión expirada" page. Post-login pages render only the designed structure (Estructura admin/deportista/entrenador, Menú) with the home content left for the next task.
- S5 — Owner decisions (L5): lockout per IP raised to 30 failed attempts in 15 minutes (per username stays 5/15); coach and athlete tablet/desktop navigation uses the side rail from their designed "inicio" artboards (not the admin structure); wrong-role URL access keeps the silent redirect to the user's own home (no role switching exists in the UI).

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| T3 | S5 | worker | 3377353 7b7bee6 |
| T2 | S4 | worker | a2a187d, f4618de |
| T1 | S1, S2, S3 | worker | 9d42d90 |

## Log

- L1 — Owner: "si, dame el script para crear el primer admin" (after the agent proposed a one-time server-side script to create the first admin, since no admin exists to create it).
- L2 — T1 done (9d42d90), verified on local Supabase (OrbStack). Notes: admins cannot change protected columns on their own row; document number 6–15 digits; pnpm test uses scripts/vitest.config.ts.
- L3 — Owner created the first admin on latin-dev (`mariocrespor`, role admin, verified). Next: real login.
- L4 — T2 done locally (a2a187d, f4618de): 208 unit tests, 57 E2E with local Supabase. Routes: /admin, /entrenador, /deportista, /sesion-expirada. Pending: apply login_attempts migration to latin-dev.
- L5 — Owner: login "funciona perfecto". Navigation for coach/athlete tablet+desktop: side rail of their inicio artboards. Wrong-role access: "porque alguien querria cambiar de rol ? para eso existen loz niveles de permiso cada rol con sus funciones dentro del sistema , nisiquiera deberia existir la opciones de \"Otro rol\"" (keep silent redirect). IP lockout 30/15 min.
