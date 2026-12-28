import { describe, expect, it } from "vitest";

import { NAV_ITEMS, ROLE_LABEL } from "./nav-config";

const labels = (role: keyof typeof NAV_ITEMS, show?: "compact" | "wide") =>
  NAV_ITEMS[role]
    .filter((item) => !show || (item.show ?? "all") === "all" || item.show === show)
    .map((item) => item.label);

describe("navigation per role (Estructura artboards, S4)", () => {
  it("admin: bottom bar and tablet rail of 'Estructura movil/tablet admin'", () => {
    expect(labels("admin", "compact")).toEqual([
      "Inicio",
      "Deportistas",
      "Pagos",
      "Horarios",
      "Más",
    ]);
  });

  it("admin: desktop sidebar of 'Estructura escritorio admin'", () => {
    expect(labels("admin", "wide")).toEqual([
      "Inicio",
      "Deportistas",
      "Pagos",
      "Horarios",
      "Entrenadores",
      "Paquetes",
      "Personalizados",
      "Documentos",
      "Asistencia",
      "Configuración",
    ]);
  });

  it("coach: 'Estructura movil entrenador' without Pagos (ADR-0036)", () => {
    expect(labels("coach")).toEqual(["Inicio", "Asistencia", "Deportistas", "Agenda"]);
    expect(labels("coach")).not.toContain("Pagos");
  });

  it("athlete: 'Estructura movil deportista' with Torneos as Próximamente (ADR-0031)", () => {
    expect(labels("athlete")).toEqual(["Inicio", "Mis clases", "Pagos", "Mi plan", "Torneos"]);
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

  it("labels the role in the desktop account card", () => {
    expect(ROLE_LABEL).toEqual({ admin: "admin", coach: "entrenador", athlete: "deportista" });
  });
});
