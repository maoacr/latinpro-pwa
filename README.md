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

| Variable | Purpose | Default |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Public base URL for metadata, robots.txt, and sitemap.xml | `http://localhost:3000` |

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, build, and E2E on every pull
request and on pushes to `main`.
