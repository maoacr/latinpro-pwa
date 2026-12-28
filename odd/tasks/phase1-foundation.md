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
- S7 — Design tokens from Claude Design with the WCAG adjustments of ADR-0031 (dark theme only; Archivo Black italic display, Inter text; `award`, `primary-text`, `destructive-text`, `input` tokens), applied once in `src/app/globals.css` (ADR-0030, ADR-0031).
- S8 — shadcn/ui components styled per the design "Componentes" page: Button (default, secondary, outline, ghost, destructive, award, link; sizes; loading), Badge (default, secondary, outline, destructive, award, muted), Input/Label/Textarea/Select/Checkbox/Switch, Card, Alert, Skeleton, Tabs, Accordion. No "Recordatorios por WhatsApp" switch; no email field (ADR-0010, ADR-0022, ADR-0031).
- S9 — Landing implemented **mobile-first** from "Landing v1 · móvil" (390 px) and enhanced to "Landing v1 · escritorio" (1440 px): navbar (Historia, Programas, Familias, Ingresar), hero "Gimnasia artística en Fusagasugá / COMPETENCIA CON CUIDADO" with WhatsApp CTA and "Pausar textos" control, history (2017, Hoy, 2027), programs (Competitivo niveles 1 a 5, Recreativo, Pedagogía UPN), CTA "Tu hija puede empezar desde los 5 o 6 años", footer with location, phone and social handles; mobile sticky bar "Consultar por WhatsApp" + "Ingresar"; motion respects `prefers-reduced-motion`; JSON-LD for the academy (ADR-0005, ADR-0026, ADR-0029, ADR-0030).
- S10 — Login screen implemented exactly from the Claude Design pages "Login · móvil" (390×844), "Login · tablet" (768×1024) and "Login · escritorio" (1440×900), mobile-first, with owner-approved adjustments (L37): the field is "Usuario" (not "Correo electrónico"; autocomplete username, no autocapitalize) and the subtitle reads "Entra con el usuario que te dio la academia" (desktop keeps "…para revisar tu plan, tus pagos y tus torneos."); "¿Olvidaste tu contraseña?" opens the academy WhatsApp (https://wa.me/573232940600); everything else as designed ("← / Volver al inicio", "BIENVENIDA DE VUELTA", "Contraseña" with "Ver" toggle, "Ingresar", "¿Aún no tienes acceso? Escríbenos por WhatsApp"). Error states use the design system (generic "Usuario o contraseña incorrectos.", lockout message, ADR-0007). No sign-up. noindex. UI only: authentication wired in a later task.

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1, S2, S3, S5, S6 | worker | b0d3f1e, ff9d69d, c5287de |
| T3 | S7, S8 | worker | eb57aff |
| T4 | S9 | worker | 31334ab |
| T5 | S10 | worker | 6e64c6a |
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
- L6 — Design exported to `latinpro/design/` and decoded; owner: "recuerda todas las directrices del proyecto y desiciones, vamos con tailwind y Shadcn". Adjustments in docs ADR-0031 (L33–L34).
- L7 — T3/T4 done: 65 unit tests, lint, typecheck, build green; landing compared visually with design at 390 px (close match). Deviations: active Ingresar link, solid CTA instead of gradient (contrast), pause control pauses caret, no scroll pinning, next-themes removed.
- L8 — Owner: "esta bien, implemeta en diseño del login mientras tanto".
- L9 — Login design found in the new export (7 pages: + Login móvil/tablet/escritorio). Owner answers: login with Usuario (ADR-0006), "¿Olvidaste tu contraseña?" opens WhatsApp, keep "tus torneos" text. Owner: "no estamos inventando NADA".
- L10 — T5 login done (6e64c6a): matches design within 1 px; deviations: solid CTA (gradient 4.4:1), input token borders, placeholder token color, md/xl breakpoints.
- L11 — Safety policy blocks agents from writing dot-env files; owner approved `env.template` (no secrets) as the variable template; copy with `cp env.template .env.local`. Variables per ADR-0032 (IPv4 pooler), ADR-0028 (CRON_SECRET), ADR-0010 (VAPID).
