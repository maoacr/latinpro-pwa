# Data model and identity (phase 1)

Supabase schema, RLS and core domain logic for phase 1, following the docs ADRs (source of truth) and the ERD proposed on 2026-12-27.
Migrations are written and tested first; they are applied to latin-dev only with owner OK, and to latin-prod only after dev (ADR-0020).

## Specs

- S1 — Username generator (ADR-0006): `firstname + firstsurname + first letter of second surname`; lowercase, no accents, ñ→n, no spaces (María José De la Cruz Peña → `mariadelacruzp`); collisions: 1) append more letters of the second surname; 2) when exhausted or no second surname, numeric suffix from 2 (`mariagomezperez2`, `mariagomez2`).
- S2 — Identity migration: `profiles` 1:1 with `auth.users` (role admin|coach|athlete, username unique, names, doc_type CC|TI + doc_number unique per type, is_minor default true for athletes, status active|inactive|retired + reason) with RLS: a user reads/updates only her own row; admins read/write all; nobody can change their own role, username or document. Internal never-shown email per account on a reserved domain (ADR-0015, ADR-0036).
- S3 — Bootstrap first admin script (owner request): run once per environment with the service role key, creates the Supabase Auth user (internal email, password = document number, email confirmed) and its `profiles` row with role admin, prints the generated username, never logs the password, refuses to run if an admin already exists.
- S4 — Real login (ADR-0006, ADR-0007, ADR-0015): the designed `/login` form authenticates against Supabase by mapping username → internal email; session in cookies via `@supabase/ssr`; per-username and per-IP lockout before calling Supabase (default 5 failed attempts → 15 minutes, values in one config module until the settings table exists); every attempt recorded in `login_attempts` (no password stored); generic error "Usuario o contraseña incorrectos.", lockout message with minutes, inactive/retired accounts rejected with the designed inactive message; private routes protected by Next.js middleware/proxy (unauthenticated → `/login`, authenticated on `/login` → home); after login redirect by role to its home route; logout with the designed "Cerrar sesión" confirmation; expired session → designed "sesión expirada" page. Post-login pages render only the designed structure (Estructura admin/deportista/entrenador, Menú) with the home content left for the next task.
- S5 — Owner decisions (L5): lockout per IP raised to 30 failed attempts in 15 minutes (per username stays 5/15); coach and athlete tablet/desktop navigation uses the side rail from their designed "inicio" artboards (not the admin structure); wrong-role URL access keeps the silent redirect to the user's own home (no role switching exists in the UI).
- S6 — Catalog and settings schema (ADR-0008, 0009, 0010, 0034, 0036): `disciplines` (seed: Gimnasia artística active, Porras inactive/phase 2); `enrollments` (athlete × discipline × modality competitive|recreational × level 1–5 required for competitive, null for recreational; an athlete may hold both modalities; assigned by admin); `packages` (discipline, modality, level, name, classes_per_month > 0, price_cop > 0 integer, active; admin CRUD; a package in use cannot be deleted, only deactivated); `personalized_tiers` (quantity, price_cop); `groups` (discipline, modality, level, coach) and `schedules` (weekday, start/end time, end > start; no rooms); `settings` key/value with defaults: payment due days 1–5, reminder frequency days and hour, class reminder lead 60 minutes, receipt retention 12 months, personalized unit price 45000, lockout values; `breb_keys` (label, key unique, active; seed `@3232940600`; the last active key cannot be deleted or deactivated). RLS: authenticated users read the catalog they need (athletes only active packages of their own enrollments; coaches their groups); only admins write; every admin write audited in `audit_log` (append-only).
- S7 — Admin creates athletes (ADR-0006, 0036, designs "Admin · … · deportistas / deportista crear / deportista credencial"): list with search and filters; create form with required first name, first surname, document type CC|TI and number (second name and second surname optional), "Es adulta" flag (default no), enrollments (discipline, modality, level); server action generates the username (S1), creates the auth user (internal email, password = document number) and the profile + enrollments atomically (rollback on failure), audits it, and shows the designed credentials card once (username + "la contraseña es el número de documento", copy icon); duplicate type+number error.

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| T4 | S6 | worker | 86a48a1 a8e2189 |
| T5 | S7 | worker | 4a5f615 |
| T3 | S5 | worker | 3377353 7b7bee6 |
| T2 | S4 | worker | a2a187d, f4618de |
| T1 | S1, S2, S3 | worker | 9d42d90 |

## Log

- L1 — Owner: "si, dame el script para crear el primer admin" (after the agent proposed a one-time server-side script to create the first admin, since no admin exists to create it).
- L2 — T1 done (9d42d90), verified on local Supabase (OrbStack). Notes: admins cannot change protected columns on their own row; document number 6–15 digits; pnpm test uses scripts/vitest.config.ts.
- L3 — Owner created the first admin on latin-dev (`mariocrespor`, role admin, verified). Next: real login.
- L4 — T2 done locally (a2a187d, f4618de): 208 unit tests, 57 E2E with local Supabase. Routes: /admin, /entrenador, /deportista, /sesion-expirada. Pending: apply login_attempts migration to latin-dev.
- L5 — Owner: login "funciona perfecto". Navigation for coach/athlete tablet+desktop: side rail of their inicio artboards. Wrong-role access: "porque alguien querria cambiar de rol ? para eso existen loz niveles de permiso cada rol con sus funciones dentro del sistema , nisiquiera deberia existir la opciones de \"Otro rol\"" (keep silent redirect). IP lockout 30/15 min.
- L6 — Owner: "Adelante" with catalog/groups/schedules schema and admin screens that do not depend on the pending payment answers.
