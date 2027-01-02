# Compact scale (docs ADR-0042, log L107)

The owner: everything looks very big, with too much padding. Polish it without hurting accessibility.

## Specs

- C1 — One measure, one name, in `src/app/globals.css`: sides of the screen, between parts, between cards, inside a card, row,
  control, two corners and seven text sizes. The three roles and the skeletons use the same ones.
- C2 — The width of the screen decides how dense it is, and never the role. Only a wide screen with a mouse gets controls of 44 px and
  fields of 15 px.
- C3 — What is pressed answers in 44 x 44 px at least, also when it looks smaller (`hit-44`), and no area covers another.
- C4 — The fields of a phone keep 16 px, so an iPhone does not zoom in.
- C5 — Nothing sticks out at 320 px, which is also a zoom of 400 % on a screen of 1280 px.
- C6 — From 768 px the title shares its line with the bell and the avatar.

## Checks

| What | Where |
| --- | --- |
| No screen writes its measures by hand, nor two text sizes at once | `src/components/compact-scale.test.ts` |
| 44 px to press, nothing covered, 16 px in the fields, nothing sticks out, in the three roles at five widths | `e2e/compact-scale.spec.ts` |
| The shell: rail, bottom bar, title, menus | `src/components/app-shell/*.test.tsx`, `e2e/auth.spec.ts` |
| Each skeleton keeps the shape of its screen | `e2e/skeletons.spec.ts` |

## Left

- For the owner to decide: see the open topics of the docs (L107).
