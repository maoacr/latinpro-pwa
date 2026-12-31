import { describe, expect, it } from "vitest";

import { CLASS_REASONS, OTHER_REASON, holidayReason, isPredefinedReason } from "./reasons";

describe("isPredefinedReason", () => {
  it.each([...CLASS_REASONS, OTHER_REASON, holidayReason("Navidad"), "La academia cierra: Clima", "El entrenador no puede a esa hora"])(
    "knows “%s”",
    (reason) => {
      expect(isPredefinedReason(reason)).toBe(true);
    },
  );

  it.each(["Mateo está enfermo", "Festivo: Mateo está enfermo", "La academia cierra: Mateo está enfermo", "Clima y Mateo", ""])(
    "takes “%s” as written by hand",
    (reason) => {
      expect(isPredefinedReason(reason)).toBe(false);
    },
  );
});
