# AGENTS.md — LatinPro PWA

Rules for any agent (human or AI) working in this repository.

## Source of truth

- Architecture decisions live in the **docs repository ADRs**:
  [maoacr/latinpro-docs](https://github.com/maoacr/latinpro-docs) — locally at `../docs`,
  under `src/content/docs/decisions/`. Read the relevant ADRs before changing architecture.
- If code and an ADR disagree, stop and raise it; do not silently diverge.
- Visual design comes from the owner's Claude Design project (ADR-0030). Design tokens are
  defined once in the Tailwind theme (`src/app/globals.css`); never hardcode colors in components.

## Three-way sync: Engram, docs, pwa

Every decision or significant change must stay consistent across the three places:

1. **Engram** (persistent memory, project `latinpro`),
2. **docs** (ADRs and documentation in `../docs`),
3. **pwa** (this repository's code).

When one changes, update the other two in the same piece of work, or flag the gap explicitly.

## Working rules

- **pnpm only** (ADR-0002). Commit `pnpm-lock.yaml`; never add `package-lock.json` or `yarn.lock`.
- **Test-first** for behavior changes (ADR-0025): write the failing Vitest/Playwright test, then the code.
- Accessibility target is **WCAG 2.2 AA** (ADR-0026); the axe E2E check must stay green.
- **Never commit secrets.** `.env*` files are git-ignored; document variables without values.
- The **Supabase service role key is server-only**: never import it in client components, never
  prefix it with `NEXT_PUBLIC_`.
- **Never push** (or open/merge PRs) without the owner's explicit OK.
- Before handing off, run: `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm test:e2e`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Migrations

- End every migration with `notify pgrst, 'reload schema';`. Without it, PostgREST on a remote project can keep a stale schema cache after `supabase db push` and fail with "Could not find a relationship between …" until it is reloaded.
- If a remote project shows that error after a push, run `notify pgrst, 'reload schema';` on it once.
