# Permission to publish photos and videos (phase 1)

The academy publishes photos and videos of athletes, mostly minors, and nothing in the app authorized it. Docs ADR-0040, with ADR-0021, log L94. No artboard: it reuses the terms sheet, the options of "elegir plan" and the cards of the record.

## Specs

- F1 — After the terms and apart from them: a yes and a no, none chosen before. Both go on, and so does "Responder después".
- F2 — A minor's yes needs the guardian who accepted the terms, the declaration, and that she was heard. A no needs nothing. An adult answers for herself.
- F3 — No answer is a no. A new text, turning 18 or a change of the mark of minor ask again.
- F4 — "Mi cuenta" shows what counts and every answer, and gives, changes or withdraws it.
- F5 — The admin reads it in the header and in "Términos" of the profile, and filters the list by it. Never answers for anyone.

## Where the rules live

| Rule | Where |
| --- | --- |
| Who answers, what a yes needs, what counts today | `image_authorizations`, its trigger and `image_use_state()`, migration `20270115110000` |
| It is never accepted with the terms | policy `consents_insert_own` and `current_consents_ok()`, same migration |
| Text and versions | `legal_documents`, kind `image_use` (`20270115100000` adds the kind, alone) |
| Form rules and sentences | `lib/image-use/answer`, `components/image-use/words` |
| When it is asked, "Responder después" | `lib/onboarding/state`, `lib/auth/access`, `lib/image-use/later` |

To publish the reviewed text: a migration that inserts version 2 of `image_use`. Everybody is asked again. If its sentence changes, change `YES_LABEL` with it.

## Log

- L1 — Owner (Dec 31): "debe estar la autorización con todo relacionado a la imagen de los menores de edad".
- L2 — The sentences are the ones of the draft for the lawyer (Dec 31). The text is marked as provisional and leaves out the rules the academy has not confirmed.
- L3 — She writes her own birth date, so that date takes the yes of a guardian away, and never lets her give one.
- L4 — Verification: lint, types, unit tests, pgTAP on a database rebuilt from zero and build pass. The built app was driven against the local Supabase with a guardian, an adult and an admin. `e2e/image-use.spec.ts` and the changes in `onboarding.spec.ts` and `athlete-record.spec.ts`, with axe, were NOT run here (no browser): CI runs them.

## Pending

- Whether coaches see it and are asked for their own image, and a notice when a permission is withdrawn (Owner; docs, Open topics).
- The reviewed text (lawyer).
