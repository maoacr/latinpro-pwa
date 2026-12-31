# Whole record of an athlete for the admin (phase 1)

The admin saw only names, document, plan and payments of an athlete, and could not write down what the academy already had. Docs ADR-0036, with ADR-0021, ADR-0022 and ADR-0035, log L92. Brief §6.2 and the "Admin · Deportistas" artboards.

## Specs

- F1 — In "Datos" the admin reads emergency contact, guardians, the athlete's phone, address and date of birth with her age, with call buttons. "Salud" and "Términos" have their own tab.
- F2 — Each block says when it is missing: she has not completed her data, the academy registered it and she has not reviewed it, or the terms are pending.
- F3 — "Nueva deportista" has "Datos adicionales": date of birth, phone, address, one or two guardians and emergency contact. All optional; a group that is started must be complete. Never health.
- F4 — On her first login she reviews what the academy registered from the first step.
- F5 — Whoever accepts the terms becomes the main guardian. A guardian registered before is only a contact and is never written for whoever accepts.
- F6 — The admin never accepts for anyone, and does not change the data of an athlete afterwards.
- F7 — "Editar entrenador" shows the mobile phone the coach wrote, read-only.
- F8 — A bar of tabs or filters that does not fit opens with the current one in sight, on every screen that uses it (`components/admin/segment-track`).

## Where the rules live

| Rule | Where |
| --- | --- |
| Who registers, once and only before she starts; no health | `register_athlete_data()`, migration `20270113100000` |
| Who accepts is the main guardian | trigger `consents_settle_guardian`, same migration |
| Reading the record and the acceptances, with the session of the admin | `lib/athletes/record`, `lib/athletes/acceptances` |
| Fields and validation of "Datos adicionales", shared with the first login | `lib/athletes/additional-data`, `components/onboarding/data-fields` |
| Account and data together, or neither | `lib/athletes/create-athlete` |
| Health and emergency cards, shared with the coach | `components/coach-athletes/health-card`, `emergency-card` |

## Log

- L1 — Owner (Dec 31): "Sí, sigue en ese orden".
- L2 — Health is not in the form, though the design lists it: it is sensitive data and nobody has authorized it before the terms (ADR-0021, ADR-0022).
- L3 — `personal_data.preloaded_at` tells what the academy registered from what she saved. It is cleared when she saves the first step.
- L4 — The coach and the admin read the same cards, so the same data looks the same.
- L5 — Verification: lint, types, 1,844 unit tests, 1,581 pgTAP tests on a database rebuilt from zero and build pass. The built app was driven against the local Supabase: registration with and without data, errors, first login with the data registered, another guardian accepting, and the three states of the record. `e2e/athlete-record.spec.ts`, with axe, was NOT run here (no browser): CI runs it.

## Pending

- Whether the admin may correct contact and emergency data, and write health at registration (Owner; docs, Open topics).
- Changing the main guardian (Owner; docs, Open topics).
