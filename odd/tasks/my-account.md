# "Mi cuenta" of the three roles (phase 1)

The athlete had only her photo, documents and notices; the coach and the admin had nothing. Docs ADR-0035, with ADR-0021 and ADR-0022, log L89. Brief §4.5, §5.5 and §6.11, and the "Deportista / Entrenador / Admin · … · mi cuenta" artboards.

## Specs

- C1 — The athlete reads and edits her data by section: Identidad, Contacto, Acudiente, Contacto de emergencia and Salud. Each one has its own page with "Guardar" and "Cancelar".
- C2 — The coach and the admin have "Mi cuenta": names, document, mobile phone, photo and notices, and the coach her documents, from the user menu and from "Más" on the phone.
- C3 — What the academy registered (names, document, username) is read-only, with "Cargado por el club". Only a missing second name or surname can be added. The admin corrects her own names.
- C4 — Of the main guardian, who accepted the terms, only the phone changes. The second one is added, changed and removed.
- C5 — Leaving with something written asks first; saving goes back with "Datos actualizados"; opening again shows what is saved.
- C6 — A birth date that does not match the minor flag says "La academia revisará este cambio", and the admin sees it in "Inicio". The flag does not change.
- C7 — The audit keeps which fields changed, never their values.

## Where the rules live

| Rule | Where |
| --- | --- |
| Who changes which field, and the audit | triggers of `profiles`, `personal_data`, `health_data` and `guardians`, migration `20270111100000` |
| Whose photo | `set_profile_photo()`, same migration |
| What each section reads and saves | `lib/accounts/my-account` and `lib/accounts/edit-account` |
| Fields and validation, shared with the first login | `components/onboarding/data-fields`, `lib/onboarding/schema` and `lib/onboarding/personal-data` |
| Birth date against the minor flag | `lib/people/age` on the screen, `athlete_alerts()` for the admin |
| Actions, with the session of the person and never the service role (but the photo file) | `app/mi-cuenta/actions` |
| Question before leaving, shared with the attendance roll | `components/leave-guard` |

## Log

- L1 — Owner (Dec 31): "Sí, empieza".
- L2 — The sections are pages and not sheets: the phone's back button works, and the forms are the ones of the first login.
- L3 — The guards are triggers because RLS lets a person write her whole row. Without them, the API accepted a new name or guardian.
- L4 — Success revalidates the whole layout: the name in the menu and the rows of the account came from the previous visit.
- L5 — "Cerrar sesión" of the artboard is not repeated in the page: it is in the user menu of every page.
- L6 — Owner (Dec 31), after the samples: the coach had no "Mis documentos" there and he did not see her photo. Compared screen by screen (docs L90): the coach has the documents card, her disciplines under her name, and in "Inicio" and "Agenda" the personalized classes cancelled (`coachCancellations`), which ADR-0038 asked for and only the athlete had.
- L7 — The own photo of the three roles was saved, opened and removed against the real local Storage.
- L8 — Owner (Dec 31): "El entrenado le faltaria el modulo de documentos en el Menu tanto mobile como Tablet y desktop", "Si" to the same for the athlete in the place of "Torneos", and "y pasa lo mismo con Torneos tanto en tablet como desktop supongo". "Documentos" is in the three sizes for both, and "Torneos" in none until it exists. On phones under 414 px the items lose their side padding, and under 390 px the text is 11 px (10 px under 344), so five long labels fit at 320 px without reading as one word.
- L9 — Verification: lint, types, 1,798 unit tests, 1,540 pgTAP tests on a database rebuilt from zero and build pass. The built app was driven against the local Supabase with the three roles (save, reopen, leave without saving, second guardian, birth date, address, names, phone, audit). `e2e/my-account.spec.ts`, with axe, was NOT run here (no browser): CI runs it.

## Pending

- Changing the main guardian (Owner; docs, Open topics).
- The admin reading the mobile phone of a coach: built with the full record of the athlete (`athlete-record.md`).
