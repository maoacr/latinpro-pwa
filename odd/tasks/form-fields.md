# Forms: alignment, names and address by parts

What the owner asked on Dec 29 (docs log L71): the fields of the forms and dialogs were out of line; the names of the guardian and the emergency contact go in four fields; the address goes by parts, always written the same way. Sources of truth: docs ADR-0021, 0022 and 0031, and the "Componentes · … · formularios" artboards.

## Specs

- F1 — One field for every form: `src/components/forms` (`Field`, `FieldGrid`, `SelectControl`, `DateControl`, `PrefixedInput`, `CheckField`, styles). The admin and onboarding forms had two copies of it, and the payment dialogs a third one written by hand.
- F2 — The controls of one line start at the same height: a field has two rows (label, control with its messages) and the fields of a line share them (subgrid). A long label or an error no longer moves its neighbor.
- F3 — The columns follow the width of the form (container query), not of the screen: a dialog is narrower than the page. A last field without a pair takes the whole line.
- F4 — Select, date and time have the box of a text input, also on iOS.
- F5 — Names: `NameFields` for the guardian (with the consent and in "Acudiente"), the second guardian and the emergency contact. First name and first surname are required, as for athletes and coaches (ADR-0006).
- F6 — Address: `lib/address/address.ts` (parts, rules, one line) and `AddressFields`. The line under the fields reads it back while it is written.

## Decisions where the owner's list is silent

| Case | Built |
| --- | --- |
| Second guardian | The same four fields |
| Bis, Sur, Este, Norte, Oeste | In the "Letra" fields, normalized ("a bis sur" is "A Bis Sur"); the quadrant of the crossing goes at the end of the line |
| More kinds of road | Transversal, Avenida Calle, Avenida Carrera, Circular and Autopista; Avenida and Autopista may have a name |
| No nomenclature (vereda, manzana and casa, kilometer) | "Otra": one required text |
| Home | Casa, Conjunto residencial or Edificio, required. A complex asks for its name and the house or apartment; a building for the apartment; tower, floor and more details are optional |
| Names saved in one field | Kept as they are. The form fills in the parts only when there is one reading (two or four words, without "de", "la"…) |
| Addresses saved in one field | Kept as they are; the form opens them as "Otra" |
| "(obligatorio)" in red, "pagos rechazar" artboard | The "Obligatorio" tag, as the rule of the "formularios" artboard says |

## Data

`20261231235500_name_and_address_parts.sql` only adds nullable columns and constraints. `consents` is evidence: no row changes. The single columns (`guardian_full_name`, `full_name`, `emergency_name`, `address`) are still written, and a constraint keeps every name equal to its parts. The version of the app before this one keeps working with the migration applied, so it goes first.

A location for the map can be added to `personal_data` next to the `address_*` columns.

## Verification

- `e2e/support/form-layout.ts` measures in the browser that the fields of a line are level, equally tall and inside the form: onboarding at 390 and 1440 px, new athlete, group and package.
