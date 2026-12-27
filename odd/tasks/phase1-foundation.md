# Phase 1 foundation

Scaffold of the `pwa` repository following the accepted ADRs in `../docs` (`docs/src/content/docs/decisions/`).
No business features yet; the Claude Design link (ADR-0030) is pending, so no visual design is implemented.

## Specs

- S1 — Next.js App Router, TypeScript strict, pnpm (ADR-0002, ADR-0018). Deployed on Vercel (ADR-0017).
- S2 — Tailwind CSS + shadcn/ui initialized; design tokens defined once in the Tailwind theme (ADR-0024, ADR-0030).
- S3 — Vitest for unit/integration, Playwright for E2E with axe accessibility checks, GitHub Actions running lint, type check, unit and E2E on every pull request (ADR-0025, ADR-0026).
- S4 — Supabase: CLI project initialized in the repo for versioned migrations; `@supabase/ssr` client helpers for server and browser; env vars documented in `.env.example` with no secrets; service role key server-only (ADR-0015, ADR-0016, ADR-0020).
- S5 — Public landing placeholder at `/` in Spanish (es-CO) with a visible login link in the navbar; `robots.txt` and `sitemap.xml` via Next.js metadata routes; private area disallowed for indexing (ADR-0005, ADR-0029).
- S6 — `AGENTS.md` and `README.md` state the three-way sync rule (Engram, docs, pwa) and link the docs ADRs as the source of truth.

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1, S2, S3, S5, S6 | worker | b0d3f1e, ff9d69d, c5287de |
| T2 | S4 | worker | e604fcc (`.env.example` pending) |

## Log

- L1 — Original request (verbatim):

  > En este folder vamos a construir un sistema de gestion de deportistas, pagos, inscripcion a torneos y otra serie de features para una academia de Gimasia artistica y Porras, pero antes de escribir una sola linea de codigo quiero que tengas muy clara la arquitectura con la que vamos a  trabajar , datos, servicios, integraciones, frameworksy  librerias , deploys, seguridad, acesibilidad, diseño, SEO, etc.. por lo que primero vamos a charlar tu y yo y te voy a contar todo lo que tengo en mente para que luego puedas escribir el codigo, este folder /latinpro es un folder paraguas para diferentes repositorios cada uno con su remoto independiente,
  >
  > -pwa
  > -docs

- L2 — Owner shared the pwa remote: `https://github.com/maoacr/latinpro-pwa.git`. Full requirements history: `docs` requirements log L1–L31.

- L3 — T1 scaffold split into three commits so native review fits its context budget; native review of the CI commit is blocked until a model is configured for `review-risk`.
- L4 — T2: Supabase CLI 3.8 generates `supabase/config.jsonc` (not `config.toml`). Writing `.env.example` is blocked for agents by the harness safety policy; the owner creates it.
- L5 — T1 independent verify: S1, S2, S5, S6 PASS; S3 confirmed by parent rerun of `pnpm test:e2e` on a clean export of c5287de (5/5 passed, incl. axe WCAG 2.2 AA). `pnpm audit --prod`: no vulnerabilities. Advisories for later: set `NEXT_PUBLIC_SITE_URL` in Vercel; CI builds twice (Playwright webServer); vitest config ESM warning; add browserless SEO routes unit test.
