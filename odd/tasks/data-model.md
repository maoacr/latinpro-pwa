# Data model and identity (phase 1)

Supabase schema, RLS and core domain logic for phase 1, following the docs ADRs (source of truth) and the ERD proposed on 2026-12-27.
Migrations are written and tested first; they are applied to latin-dev only with owner OK, and to latin-prod only after dev (ADR-0020).

## Specs

- S1 — Username generator (ADR-0006): `firstname + firstsurname + first letter of second surname`; lowercase, no accents, ñ→n, no spaces (María José De la Cruz Peña → `mariadelacruzp`); collisions: 1) append more letters of the second surname; 2) when exhausted or no second surname, numeric suffix from 2 (`mariagomezperez2`, `mariagomez2`).
- S2 — Identity migration: `profiles` 1:1 with `auth.users` (role admin|coach|athlete, username unique, names, doc_type CC|TI + doc_number unique per type, is_minor default true for athletes, status active|inactive|retired + reason) with RLS: a user reads/updates only her own row; admins read/write all; nobody can change their own role, username or document. Internal never-shown email per account on a reserved domain (ADR-0015, ADR-0036).
- S3 — Bootstrap first admin script (owner request): run once per environment with the service role key, creates the Supabase Auth user (internal email, password = document number, email confirmed) and its `profiles` row with role admin, prints the generated username, never logs the password, refuses to run if an admin already exists.

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1, S2, S3 | worker | 9d42d90 |

## Log

- L1 — Owner: "si, dame el script para crear el primer admin" (after the agent proposed a one-time server-side script to create the first admin, since no admin exists to create it).
- L2 — T1 done (9d42d90), verified on local Supabase (OrbStack). Notes: admins cannot change protected columns on their own row; document number 6–15 digits; pnpm test uses scripts/vitest.config.ts.
