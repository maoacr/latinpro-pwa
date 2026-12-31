# Edit coach and profile photos (phase 1)

The admin corrects a coach after creating her, and coaches and athletes have a profile photo, following docs ADR-0006, 0007, 0014, 0022, 0026, 0030, 0035 and 0036 (source of truth), brief §3.2 and §4.5, and the "Admin · … · entrenadores / entrenador alta / mi cuenta", "Deportista · … · mi cuenta" and "Componentes · avatar credencial / modales" artboards.

## Specs

- F1 — Edit coach: the names of the creation form, with a `coach.updated` audit row (old and new names). The username and the document are shown read-only and never change here, the same as the athlete's "Datos personales": they are her sign-in data (ADR-0006, ADR-0007).
- F2 — Photo of a coach: the admin adds it when creating her, and adds, changes or removes it when editing. It shows in a circle in "Entrenadores", with the initials when there is none.
- F3 — Photo of an athlete: she adds, changes or removes her own in "Mi cuenta" (user menu). The admin sees it in the list and in her profile.
- F4 — Privacy (ADR-0014, ADR-0022): private bucket `profile-photos`. Read by the owner and active admins only. No client key can write to it: the server checks the real content, drops the metadata and uploads; `set_profile_photo()` decides who may change whose photo and audits it. Replacing or removing deletes the old file at once. Links last 5 minutes and are never logged.

## Tasks

| ID | Specs | Route | Commit |
| --- | --- | --- | --- |
| F1-F4 | all | inline | see git log of feat/profile-photos |

## Decisions where the docs are silent

The more private option, or the one that is easiest to change. "Owner" marks the ones waiting for the owner (docs, Open topics).

| Case | Built | Where |
| --- | --- | --- |
| Correcting a coach's or an athlete's document | Apart from the names: it is the password. See [correct-document.md](correct-document.md) | `correctDocument` |
| Admin adding or removing an athlete's photo (Owner) | No, only she does (ADR-0035); the database refuses it | `set_profile_photo` |
| A coach seeing the photos of her athletes (Owner) | No. Brief §5.2 draws the photo in the attendance list, ADR-0036 does not list it among what a coach sees | policy `profile_photos_select_own_or_admin` |
| Photo of a retired athlete (Owner) | Kept, seen by admins only | `retireAthlete` |
| A coach changing her own photo | No: her "Mi cuenta" does not exist yet. She can already read it | `set_profile_photo` |
| Photo fails while creating a coach | The coach stays, because her credentials are shown once; a warning says to add it from Editar | `createCoach` |
| Size | 512 × 512, WebP (JPEG where the browser cannot encode WebP), 512 KB at most; the chosen file up to 20 MB | `src/lib/photos` |

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| entrenadores | No photo | Circle of 52 px ("Avatar" component) in each row | Owner |
| entrenadores | "Ver" | "Editar" | The profile has no artboard (ADR-0030); the owner asked to edit |
| Deportista · mi cuenta | Initials only, with email, phone and "Notificaciones" | Header card with the photo and its actions | ADR-0035; the rest is a later task |
| deportistas, deportista perfil | No photo / initials | Photo or initials | ADR-0022 |

## Log

- L1 — Owner (Dec 29): "También veo que un entrenador después de creado no se puede editar. Y me gustaría que pudieran subir una foto de perfil, tanto las deportistas en sus perfiles, como a la hora de crear los entrenadores para ver la fotografía en un círculo al lado de toda su información en las cards de entrenadores."
- L2 — Copy and states without artboard: "Editar entrenador", "Guardar cambios", "El usuario y el documento no cambian, porque son los datos con los que ingresa."; "Agregar foto", "Cambiar foto", "Tomar foto" (touch devices only), "Quitar foto", "Usar foto", "Guardar foto", "Reintentar"; the crop ("Ajusta la foto", "Arrastra la foto o usa los controles.", "Acercar", "Mover a los lados", "Mover arriba o abajo"); "¿Quitar la foto?" and its text; "Es opcional. Solo la ven tú y la administración."; the messages of `src/lib/photos/photo.ts`; toasts "Foto guardada", "Foto quitada", "Datos guardados".
- L3 — Metadata is dropped twice: the browser re-encodes the crop, and the server rebuilds the file without EXIF, XMP, comments or trailing data (`sanitize.ts`), because Safari writes its own EXIF block and a request can be made without our screen.
- L4 — `compressImage` (receipts) and the crop share `src/lib/images/encode.ts`. `provisionAccount` now answers the new user id, used only on the server.
- L5 — Migration `20261231180000_profile_photos.sql`, applied only to the local stack. It must be on a database before this code runs there.
- L6 — Verification: lint, typecheck, unit, pgTAP on a database rebuilt from zero, build, and 43 checks over HTTP of the built app against the local Supabase as admin, coach, two athletes and without a session (pages, server actions, storage and RPC called directly). The agent's environment has no browser, so the Playwright spec `profile-photos` (with axe) runs only in CI, and nobody has seen the screens yet. The camera button and the crop need a check on a real phone.

## Pending

- Photo in the first-login form (ADR-0022 lists it as optional, "Tus datos" has no field for it in the artboard).
- Rest of "Mi cuenta" of the athlete (ADR-0035), and the ones of coach and admin.
