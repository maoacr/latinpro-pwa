import { describe, expect, it } from "vitest";

import { NO_SIGNAL_PATH, OFFLINE_PATH, wantedAddress } from "./paths";

describe("wantedAddress", () => {
  const to = (address: string) => wantedAddress(`?de=${encodeURIComponent(address)}`, "/deportista");

  it.each(["/deportista/pagos", "/deportista/clases?vista=semana&dia=3", "/entrenador/asistencia?clase=a", "/login"])(
    "goes back to %s",
    (address) => expect(to(address)).toBe(address),
  );

  it.each([
    "",
    "//other.site/deportista",
    "/\\other.site/deportista",
    "https://other.site/deportista",
    "javascript:alert(1)",
    "deportista/pagos",
    "/",
    "/bienvenida/terminos",
    "/deportistas",
    NO_SIGNAL_PATH,
    `${OFFLINE_PATH.athlete}?de=%2Fdeportista`,
  ])("goes home instead of %j", (address) => expect(to(address)).toBe("/deportista"));

  it("goes home without an address", () => expect(wantedAddress("", "/admin")).toBe("/admin"));
});
