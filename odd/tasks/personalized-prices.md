# Price of the personalized classes and their bundles (phase 1)

The app charged the initial 45,000 and nobody could change it or create a bundle. Docs ADR-0009, ADR-0013, ADR-0036 and ADR-0037, log L93.

## Specs

- PP1 — In "Paquetes", below the monthly ones, the admin changes the price of a class and creates, edits, activates and deactivates bundles (2 to 99 classes and their price together).
- PP2 — An active bundle always costs less than its classes one by one. The form, the server action and the database refuse the opposite, from both sides.
- PP3 — A charge already created never changes. The screens say from when a price counts.
- PP4 — A change that makes somebody pay another price from the next charge on is saved only after the admin sees how many and how much. If that changed meanwhile, it is asked again.
- PP5 — A plan keeps its quantity. Without its bundle, it costs the price of a class × the quantity. "Mi plan" and the profile show the next total when it is not the one of the month already charged.
- PP6 — When she chooses, the athlete sees the price of a class and the active bundles with their saving.

## Where the rules live

| Rule | Where |
| --- | --- |
| Limits, always cheaper, how many athletes have each quantity | migration `20270114100000`, tests `36_personalized_prices` |
| Forms, saving, who pays another price, texts | `lib/catalog/personalized-prices` |
| Confirming with what was seen | `app/admin/paquetes/personalizadas/actions`, `components/admin/packages/price-change` |
| Next total | `nextTotalCop` in `lib/plans/plan-summary` |

## Log

- L1 — No artboard draws these prices. The design brief (6.4 and 3.3) puts them in "Paquetes" and in the choice of the plan; the look is the one of the monthly packages and of the package rows.
- L2 — `choose_plan()` accepted any quantity: one request by hand with a huge number made the total overflow and stopped `create_monthly_charges()` for everybody. Now a plan has at most 99.
- L3 — The unit price and a bundle can be saved at the same time by two admins: the trigger of the bundle takes the row of the setting `for share`, so the second one is checked against the first.
- L4 — The next screen, the settings of ADR-0036, does not repeat the price of a class: it is here.
- L5 — Who pays another total is now told (push-notices N7, docs L98). The dialog and the note of "Paquetes" say so.
