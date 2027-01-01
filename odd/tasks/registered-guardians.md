# The registered guardians in the first login, and going back in it (phase 1)

The sheet of the terms asked again for the guardians the academy had registered, and going back from the last screen left the athlete in a form that always failed. Docs ADR-0021 and ADR-0022, log L101. The choice of the guardian has no artboard: it uses the rows of "elegir plan".

## Specs

- F1 — With registered guardians the sheet asks who accepts: one of them, or "Otra persona". Nobody is chosen and no box is ticked. Choosing another one clears the boxes and the document.
- F2 — A registered guardian only writes her document. "Corregir nombre o parentesco" opens the rest, and she is still the same person.
- F3 — Whoever accepts is the main guardian. The other one stays as second, with her phone. With two registered and another person, she says which one stays.
- F4 — The guardian is known by the id of her row, never by her name.
- F5 — Nothing is accepted when the documents, the guardians or the mark of minor are not the ones on the screen: "Ver los datos actuales". Accepting twice records it once.
- F6 — After the first login a new version is accepted by whoever is there and moves nobody.
- F7 — In the step of the guardian, who accepted is read-only and only her phone is asked when it is missing.
- F8 — Every step saves only over what it showed, in the first login and in "Mi cuenta", with the date of birth and health.
- F9 — A finished step leaves the history. Sent again from an old screen, it writes nothing and opens the step she is in.
- F10 — Without a session she goes to sign in again and continues where she was. The log says why, without personal data. When Auth does not answer she can send it again.

## Where the rules live

| Rule | Where |
| --- | --- |
| The acceptance and its guardian, all or nothing; no direct insert in `consents` | `accept_terms()`, migration `20270125100000` |
| Contact, guardians and emergency contact, also in the first login | `save_athlete_contact()`, same migration |
| Sending a step again, and the session | `step()` in `app/bienvenida/actions` |
| The forms of the first login reach their action; only the pages have the gate | `isAction` in `lib/auth/access`, `lib/supabase/proxy` |
| Who accepts | `components/onboarding/consent-guardian`, `components/forms/option-rows` |

## Log

- L1 — Owner (Jan 1): docs L101, with both reports word for word.
- L2 — The gate answered the POST of a server action with a redirect, which the browser reads as a failed action: "No pudimos guardar tus datos", for ever and with nothing in the log. That is why the actions decide where to go.
- L3 — The trigger `consents_settle_guardian` compared names: with another spelling it deleted the main guardian and her phone. It is gone.
- L4 — `database.types.ts` was generated from the local database.
- L5 — Verification: lint, types, unit tests, all the pgTAP tests on a database rebuilt from zero and build pass. The built app was driven against the local Supabase, with the client code of Next.js and no browser: who accepts in every case, going back from each step, two tabs, a lost answer, no connection, and a session ended on the server. `e2e/registered-guardians.spec.ts`, with axe, runs in CI.
- L6 — CI found a third case: the browser kept the redirect of `/deportista` to a step, and after finishing it the back button went from one to the other until "too many redirects". The redirects of the gate are now `no-store` (`lib/supabase/proxy`).
- L7 — A finished step is not in the history, so going back from the first page of the app leaves it. Opening it again shows the step she is in.

## Pending

- More than two guardians (Owner; docs, Open topics). Another main guardian after the first login is in `change-guardian.md`.
- Athletes who accepted before this in production: their guardians are checked by hand in "Datos" and "Auditoría".
- A form left open for one athlete and sent after another athlete signs in on the same browser is compared with the data of the second one, and is only stopped when they differ.
