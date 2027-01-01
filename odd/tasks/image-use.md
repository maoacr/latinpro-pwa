# Permission to publish photos and videos (phase 1)

The academy publishes photos and videos of athletes, mostly minors, and nothing in the app authorized it. Docs ADR-0040, with ADR-0021, log L95. No artboard: it reuses the terms sheet, the options of "elegir plan" and the cards of the record.

## Specs

- F1 — After the terms and apart from them: a yes and a no, none chosen before. Both go on, and so do "Responder después" and "Firmar después", which are asked only once for each text.
- F2 — A minor's yes needs the guardian who accepted the terms, the declaration, that she was heard, and the signature. A no needs nothing. An adult signs for herself.
- F3 — No answer is a no. A new text, turning 18 or a change of the mark of minor ask again.
- F4 — "Documentos" shows what counts and every answer, and gives, changes or withdraws it.
- F5 — The admin reads it in the header and in "Términos" of the profile, and filters the list by it. Never answers for anyone.
- F6 — The signature is drawn on a white space, from side to side on a phone and up to 512 px, or it is an image. Clear and do it again; an empty one, a dot or a short line is refused; turning the phone keeps it.
- F7 — Until it is signed or refused it is pending in "Documentos", and counts in "Inicio", "Mi cuenta" and what the admin sees. Nobody takes it off the list.
- F8 — A signed yes has a record in PDF for her account and the admins, which stays after it is withdrawn.

## Where the rules live

| Rule | Where |
| --- | --- |
| Who answers, what a yes needs, what counts today | `image_authorizations`, its trigger and `image_use_state()`, migration `20270119110000` |
| It is never accepted with the terms | policy `consents_insert_own` and `current_consents_ok()`, same migration |
| Text and versions | `legal_documents`, kinds `image_use_minor` and `image_use_adult`, one text for each (`20270119100000` adds the kinds, alone) |
| Form rules and sentences | `lib/image-use/answer`, `components/image-use/words` |
| When it is asked, "Responder después" | `postpone_image_question()`, `lib/onboarding/state`, `lib/auth/access` |
| Space to sign, strokes and image | `components/image-use/signature-pad`, `lib/image-use/ink`, `signature-image` |
| Check of the image and its file | `lib/image-use/clean-signature`, `signature-store`, bucket `image-signatures` |
| Who signed, the code of the record | trigger of `image_authorizations`, `image_evidence()`, `image_authorization_record()` |
| PDF of the record | `lib/image-use/record-pdf`, `/api/permiso-fotos/[id]` |

To publish the reviewed text: a migration that inserts version 2 of `image_use_minor` and of `image_use_adult`. Everybody is asked again, and who had signed signs again; a new version of only one asks only the people of that text. If its sentence changes, change `YES_LABEL` and the texts of the signature with it. `SIGNATURE_NOTICE` names everything that is kept.

## Log

- L1 — Owner (Dec 31): "debe estar la autorización con todo relacionado a la imagen de los menores de edad".
- L2 — The sentences are the ones of the draft for the lawyer (Dec 31). The text is marked as provisional and leaves out the rules the academy has not confirmed.
- L3 — She writes her own birth date, so that date takes the yes of a guardian away, and never lets her give one.
- L4 — Owner (Dec 31): the guardian signs with the finger or uploads an image; signing never blocks and waits in "Documentos"; no code to the email.
- L5 — The SHA-256 of the image is in the name of its file, which only the server writes, so the database does not trust the call for it.
- L6 — The text has two documents, one for a minor and one for an adult, so the record only holds what was signed. Changing the mark of minor asks again.
- L7 — Verification: lint, types, unit tests, pgTAP on a database rebuilt from zero and build pass. The built app was driven against the local Supabase with a guardian, an adult and an admin, in jsdom with a canvas of its own. `e2e/image-use.spec.ts` (with a finger at 320 px and turning the phone) and the changes in other specs, with axe, were NOT run here (no browser): CI runs them.

## Pending

- Whether coaches see it and are asked for their own image, and a notice when a permission is withdrawn (Owner; docs, Open topics).
- The reviewed text, and how long a signature is kept (lawyer).
- Signing on a real phone, with the finger.
