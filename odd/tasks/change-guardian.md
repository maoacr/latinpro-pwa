# Another main guardian after the first login (phase 1)

Who accepted the terms could not be replaced. Now the admin asks for it and the new guardian accepts. Docs ADR-0021, log L102. It has no artboard: the admin has the form of "Corregir" with the rows of "elegir plan", and the new guardian the sheet of "terminos menor".

## Specs

- F1 — The admin starts it in "Datos" of an active minor who finished her first login: the registered second guardian or another person (four names, relationship, phone), and who stays as second. Nobody is chosen beforehand, and the form says what will happen.
- F2 — Nothing changes until the new guardian accepts. The record shows it as pending, with who asked, and "Cancelar cambio". One at a time, and it does not expire.
- F3 — The app of the athlete opens on `/bienvenida/acudiente`: the terms and the policy in force, with the document and the declaration, nothing ticked. "Hacerlo después" lets her in, and it waits in "Inicio" and "Mi cuenta".
- F4 — Accepting records the acceptance and settles the guardians in one transaction. Earlier acceptances never change, and there are never more than two guardians nor a minor without a main one.
- F5 — If a guardian, a document or her mark of minor changed meanwhile, or the change was cancelled, nothing is accepted and the sheet says so. Accepting twice records it once.
- F6 — While it waits, guardians are not added, removed or renamed by anybody; their phones change.
- F7 — The permission of photos is asked again: what the guardian before answered stops counting.
- F8 — The emergency contact does not change by itself. Both screens say so when it is who leaves.
- F9 — One notice to her, without names, that goes away when the change is closed. "Auditoría" has who asked, who cancelled and when it changed, without names.
- F10 — Once closed, the change keeps when and how it ended, and nothing of the person.

## Where the rules live

| Rule | Where |
| --- | --- |
| Asking, cancelling, leaving for later and accepting | `request_`, `cancel_`, `postpone_` and `accept_guardian_change()`, migration `20270126100000` |
| The acceptance and who the guardians are, shared with the first login | `record_guardian_consent()`, `settle_guardians()`, same migration |
| Guardians as they are while it waits | trigger `guardians_wait_for_change` |
| Which answer about photos counts | `image_use_state()` |
| Where the app opens | `pendingOnboardingPath()`, `onboardingTarget()` in `lib/auth/access` |
| The forms and their words | `lib/guardians/change`, `components/admin/athletes/guardian-change-form`, `components/onboarding/guardian-change-form` |

## Log

- L1 — Owner (Jan 1): docs L102.
- L2 — The sheet of the terms is now `components/onboarding/acceptance-sheet`, shared by the first login and this change.
- L3 — It is published in this order: the migration first and the app right after. The app of before works with the new database; the new one does not work with the old one.
- L4 — Found on the way: in the sheet and in "Nueva deportista", correcting a field after an error took the focus to the summary at the first letter, which closes the keyboard of a phone. The summary takes it only when the form is sent.
- L5 — Verification: lint, types, unit tests, all the pgTAP tests on a database rebuilt from zero and build pass. The built app was driven against the local Supabase, with the client code of Next.js and no browser: asking, leaving for later, accepting, cancelling with the sheet open, two tabs, a lost answer, no connection, a lost session, and 24 rounds of accepting, cancelling and correcting at the same moment. `e2e/change-guardian.spec.ts`, with axe, runs in CI.

## Pending

- Owner: whether the family can ask for it, a notice to the admins when it is accepted, the photos meanwhile, and more than two guardians (docs, Open topics).
- A minor without a main guardian, because she was registered as an adult, cannot use it.
