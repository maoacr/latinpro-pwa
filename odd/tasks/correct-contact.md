# An admin corrects the contact of an athlete (phase 1)

The admin read the contact, the guardians and the emergency contact of an athlete, and only she could change them. Docs ADR-0036, with ADR-0035, ADR-0022 and ADR-0021, log L96. No artboard: the forms are the ones of "Mi cuenta".

## Specs

- F1 — In "Datos", the cards of the emergency contact, the guardians and the contact have "Corregir" in their title ("Agregar" when there is nothing yet).
- F2 — The admin corrects the phone and the address, the emergency contact, the phone of the main guardian and the whole second guardian. Never who accepted the terms, the date of birth, health or the acceptances.
- F3 — A form is saved only if that data is still as it was when it opened. Otherwise nothing is written, it says so, keeps what was written and offers to load the current data. The same in "Mi cuenta", and since docs L101 in every step of the first login, with the date of birth and health.
- F4 — Before her first login the address can be missing, and she reviews it all. While she fills in her first login, the admin only reads.
- F5 — Inactive and retired athletes can be corrected.
- F6 — Every change is audited with its author and the fields, without the values.

## Where the rules live

| Rule | Where |
| --- | --- |
| Who, when, which columns, and the comparison with what the form showed | `save_athlete_contact()`, migration `20270120100000`, replaced in `20270125100000` |
| Columns of each section, and the call | `lib/onboarding/contact-data` |
| Validation shared by both forms and the server | `lib/onboarding/contact-change`, over the steps of the first login |
| Saving from "Mi cuenta" and from the admin | `lib/accounts/edit-account`, `lib/athletes/correct-contact` |
| The form | `components/account/account-form`, `components/admin/athletes/contact-form` |

## Log

- L1 — Owner (Dec 31): "Sí, añádelo".
- L2 — The columns are listed twice, in the function and in `contact-data`. If they stop being the same, every save answers "changed" and the E2E fails: it never overwrites in silence.
- L3 — The emergency contact has no relationship: the first login does not ask for it either.
- L4 — "in-progress" in the record now means that she accepted the terms and has not finished, which is when her data is only hers.
- L5 — Verification: lint, types, 1,919 unit tests, 1,692 pgTAP tests on a database rebuilt from zero and build pass. Two transactions at the same time: the second one answers "changed". The built app was driven against the local Supabase with the admin and the athlete. `e2e/correct-contact.spec.ts`, with axe, was NOT run here (no browser): CI runs it.

## Pending

- Whether the athlete gets a notice of the correction (Owner; docs, Open topics).
