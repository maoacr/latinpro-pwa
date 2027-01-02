# LatinPro — PWA

Web application of **LatinPro**, a sports academy in Colombia: a public landing page (`/`) and,
behind authentication, the management system for students, plans, payments, and attendance.

Architecture decisions are documented in the docs repository
([maoacr/latinpro-docs](https://github.com/maoacr/latinpro-docs), locally `../docs`), which is the
source of truth. See [AGENTS.md](./AGENTS.md) for working rules, including the three-way sync
between Engram, docs, and this repository.

## Stack

| Area | Choice | ADR |
| --- | --- | --- |
| Package manager | pnpm | [ADR-0002](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0002-pnpm.md) |
| Framework | Next.js App Router, TypeScript strict | [ADR-0018](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0018-nextjs-app-router.md) |
| Hosting | Vercel | [ADR-0017](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0017-vercel-deploy.md) |
| UI | Tailwind CSS + shadcn/ui (Radix) | [ADR-0024](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0024-tailwind-shadcn.md) |
| Design system | Claude Design (pending link) | [ADR-0030](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0030-claude-design-system.md) |
| Testing & CI | Vitest, Playwright + axe, GitHub Actions | [ADR-0025](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0025-testing-and-ci.md) |
| Accessibility | WCAG 2.2 AA | [ADR-0026](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0026-accessibility-wcag-aa.md) |
| Landing & SEO | Public landing, `es-CO`, robots/sitemap, private area noindex | [ADR-0005](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0005-public-landing-entry.md), [ADR-0029](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0029-landing-seo.md) |
| Auth & data | Supabase | [ADR-0015](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0015-supabase-auth.md), [ADR-0016](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0016-supabase-postgres.md) |

## Requirements

- Node.js (version in [`.nvmrc`](./.nvmrc))
- pnpm (version pinned in `package.json` `packageManager`)

## Commands

```bash
pnpm install                          # install dependencies
pnpm dev                              # development server at http://localhost:3000
pnpm lint                             # ESLint
pnpm typecheck                        # tsc --noEmit
pnpm test                             # Vitest unit tests
pnpm build                            # production build
pnpm start                            # serve the production build
pnpm exec playwright install chromium # once, before E2E
pnpm test:e2e                         # Playwright E2E + axe (builds and starts the app)
```

## Environment variables

Documented in [`.env.example`](./.env.example); copy it to `.env.local` for local development.
Real `.env*` files are git-ignored. Values are validated with zod in `src/lib/env.ts`.

| Variable | Purpose | Default |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | required |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key (browser-safe; RLS enforces access) | required |
| `NEXT_PUBLIC_SITE_URL` | Public base URL for metadata, robots.txt, and sitemap.xml | `http://localhost:3000` |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key. **Server-only**; set only in Vercel env vars for deployed environments | required on the server for admin operations |

## Supabase

Auth, Postgres, and Storage run on Supabase
([ADR-0014](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0014-file-storage-retention.md),
[ADR-0015](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0015-supabase-auth.md),
[ADR-0016](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0016-supabase-postgres.md)).
The Supabase CLI project lives in [`supabase/`](./supabase): `config.jsonc` (public sign-up
disabled; accounts are created only by the admin, server-side), `migrations/`, and `seed.sql`.

### Local workflow

Requires Docker.

```bash
pnpm db:start                 # start the local stack; prints the local URL and keys for .env.local
pnpm db:migration <name>      # create supabase/migrations/<timestamp>_<name>.sql
pnpm db:reset                 # recreate the local db: apply all migrations, then seed.sql
pnpm db:types                 # regenerate src/lib/supabase/database.types.ts from the local db
pnpm db:stop                  # stop the local stack
```

Schema changes are always versioned migrations in this repository, never manual edits in the
dashboard. Seeds are **synthetic only**; production data is never copied to development.

### Client helpers (`src/lib/supabase/`)

| File | Use | Key |
| --- | --- | --- |
| `client.ts` | Client Components (`createBrowserClient`) | anon |
| `server.ts` | Server Components, Server Functions, Route Handlers (`createServerClient` + cookies) | anon + user session |
| `admin.ts` | Server-only admin operations; bypasses RLS (`import "server-only"`) | service role |

### Environments

Two separate Supabase projects
([ADR-0020](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0020-supabase-environments.md)):

| Supabase project | Used by |
| --- | --- |
| Development | Local development and Vercel Preview deployments |
| Production | Vercel Production |

Each Vercel environment has its own Supabase URL and keys. Migrations are applied to
development first and promoted to production only after they pass there.

The server runs in Oregon (`pdx1`), next to the production database (`us-west-2`), for every
deployment. The region is set in [`vercel.json`](./vercel.json), which wins over the one in the
Vercel settings. To go back to Virginia, change it to `iad1` and deploy
([ADR-0017](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0017-vercel-deploy.md)).

#### Remote migrations

The **Database migrations** workflow
([`db-migrations.yml`](./.github/workflows/db-migrations.yml)) applies pending migrations, so
nobody types a database URL. Start it by hand (Actions, "Run workflow"), choosing the branch and
the database. By default it only lists what is pending; check `apply` to push.

Setup, once, in the repository settings under **Environments**:

| Environment | Secret `SUPABASE_DB_URL` | Protection |
| --- | --- | --- |
| `latin-dev` | Session Pooler URL of the development project | none |
| `latin-prod` | Session Pooler URL of the production project | required reviewer (the owner), deployments only from `main` |

The URL is the one in **Connect**, **Session pooler** (port 5432,
[ADR-0032](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0032-supabase-ipv4.md)),
with the database password in it. The run prints the project ref, never the URL.

### Primer admin

There is no admin to create the first admin, so a one-time script creates it with the service
role key ([ADR-0006](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0006-admin-provisioned-accounts.md),
[ADR-0007](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0007-document-as-password.md),
[ADR-0015](https://github.com/maoacr/latinpro-docs/blob/main/src/content/docs/decisions/0015-supabase-auth.md)).
Run it **once per environment**: first latin-dev, then latin-prod.

Prerequisites:

- The identity migration (`supabase/migrations/*_identity.sql`) is applied to that project.
- `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` of that project are set (loaded from
  `.env*` files like Next.js does; variables already set in the shell take precedence).
- Public sign-ups are disabled in that Supabase project (Authentication settings).

```bash
pnpm admin:bootstrap -- --first-name Ana --first-surname Prueba [--second-surname Gómez] \
  --doc-type CC --doc-number 123456789 [--dry-run]
```

It refuses to run if an admin already exists. It generates the username (ADR-0006), creates the
Auth user with the internal email `<username>@usuarios.somoslatinpro.com` (never receives mail),
password = document number and email confirmed, then inserts the `profiles` row with role admin;
if that insert fails it deletes the Auth user. It prints the environment host, the username and a
reminder that the password is the document number; it never prints the password, the keys, or the
full document number. `--dry-run` makes no network call and writes nothing (the username shown
assumes no collisions).

CI (`.github/workflows/ci.yml`) runs on every pull request and on pushes to `main`, in two jobs:

- **Lint, typecheck and unit**, plus the E2E tests tagged `@no-supabase` against a build without Supabase.
- **Database and E2E**: a local Supabase with the pull request's migrations, the pgTAP suite, and
  every other E2E test. It uses the demo keys of that throwaway stack, never a remote project.

A skipped E2E test fails CI.
