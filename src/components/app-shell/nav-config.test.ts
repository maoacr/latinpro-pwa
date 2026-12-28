import { describe, expect, it } from "vitest";

import { BOTTOM_NAV_ITEMS, NAV_ITEMS, ROLE_LABEL } from "./nav-config";

const labels = (items: readonly { label: string }[]) => items.map((item) => item.label);
const icons = (items: readonly { label: string; icon: string }[]) =>
  items.map((item) => [item.label, item.icon]);

describe("side navigation per role (tablet compact and desktop expanded)", () => {
  it("admin: the 10 items and icons of the 'Admin · tablet|escritorio · *' artboards", () => {
    expect(icons(NAV_ITEMS.admin)).toEqual([
      ["Inicio", "home"],
      ["Deportistas", "users"],
      ["Pagos", "card"],
      ["Horarios", "calendar"],
      ["Entrenadores", "user"],
      ["Paquetes", "tag"],
      ["Personalizados", "list"],
      ["Documentos", "file"],
      ["Asistencia", "check"],
      ["Configuración", "gear"],
    ]);
  });

  it("coach: 'Entrenador · tablet|escritorio · *' without Pagos (ADR-0036)", () => {
    expect(icons(NAV_ITEMS.coach)).toEqual([
      ["Inicio", "home"],
      ["Asistencia", "check"],
      ["Deportistas", "users"],
      ["Agenda", "calendar"],
    ]);
    expect(labels(NAV_ITEMS.coach)).not.toContain("Pagos");
  });

  it("athlete: 'Deportista · tablet|escritorio · *' with Torneos as Próximamente (ADR-0031)", () => {
    expect(icons(NAV_ITEMS.athlete)).toEqual([
      ["Inicio", "home"],
      ["Mis clases", "calendar"],
      ["Pagos", "card"],
      ["Mi plan", "list"],
      ["Torneos", "trophy"],
    ]);
    const torneos = NAV_ITEMS.athlete.find((item) => item.label === "Torneos");
    expect(torneos).toMatchObject({ soon: true });
    expect(torneos?.href).toBeUndefined();
  });

  it("links Inicio to each role home and admin Deportistas to its list", () => {
    expect(NAV_ITEMS.admin.filter((i) => i.href).map((i) => i.href)).toEqual([
      "/admin",
      "/admin/deportistas",
    ]);
    expect(NAV_ITEMS.coach.filter((i) => i.href).map((i) => i.href)).toEqual(["/entrenador"]);
    expect(NAV_ITEMS.athlete.filter((i) => i.href).map((i) => i.href)).toEqual(["/deportista"]);
  });
});

describe("mobile bottom bar per role ('Estructura movil …', unchanged)", () => {
  it("admin: Inicio, Deportistas, Pagos, Horarios and Más", () => {
    expect(icons(BOTTOM_NAV_ITEMS.admin)).toEqual([
      ["Inicio", "home"],
      ["Deportistas", "users"],
      ["Pagos", "card"],
      ["Horarios", "clock"],
      ["Más", "target"],
    ]);
    expect(BOTTOM_NAV_ITEMS.admin.filter((i) => i.href).map((i) => i.href)).toEqual([
      "/admin",
      "/admin/deportistas",
    ]);
  });

  it("coach and athlete: the same items as their side rail", () => {
    expect(BOTTOM_NAV_ITEMS.coach).toBe(NAV_ITEMS.coach);
    expect(BOTTOM_NAV_ITEMS.athlete).toBe(NAV_ITEMS.athlete);
  });
});

describe("account card", () => {
  it("labels the role in the desktop account card", () => {
    expect(ROLE_LABEL).toEqual({ admin: "admin", coach: "entrenador", athlete: "deportista" });
  });
});
