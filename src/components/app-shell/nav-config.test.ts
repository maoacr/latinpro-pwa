import { describe, expect, it } from "vitest";

import { BOTTOM_NAV_ITEMS, MORE_HREF, MORE_ITEMS, NAV_ITEMS, subpageTitle } from "./nav-config";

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
      ["Documentos", "file"],
    ]);
    expect(labels(NAV_ITEMS.coach)).not.toContain("Pagos");
  });

  it("athlete: 'Deportista · tablet|escritorio · *', with Documentos in the place of Torneos (L90)", () => {
    expect(icons(NAV_ITEMS.athlete)).toEqual([
      ["Inicio", "home"],
      ["Mis clases", "calendar"],
      ["Pagos", "card"],
      ["Mi plan", "list"],
      ["Documentos", "file"],
    ]);
  });

  it("links the items whose screens exist", () => {
    expect(NAV_ITEMS.admin.filter((i) => i.href).map((i) => i.href)).toEqual([
      "/admin",
      "/admin/deportistas",
      "/admin/pagos",
      "/admin/horarios",
      "/admin/entrenadores",
      "/admin/paquetes",
      "/admin/personalizados",
      "/admin/documentos",
      "/admin/asistencia",
      "/admin/configuracion",
    ]);
    expect(NAV_ITEMS.coach.filter((i) => i.href).map((i) => i.href)).toEqual([
      "/entrenador",
      "/entrenador/asistencia",
      "/entrenador/deportistas",
      "/entrenador/agenda",
      "/entrenador/documentos",
    ]);
    expect(NAV_ITEMS.athlete.filter((i) => i.href).map((i) => i.href)).toEqual([
      "/deportista",
      "/deportista/clases",
      "/deportista/pagos",
      "/deportista/plan",
      "/deportista/documentos",
    ]);
  });
});

describe("page titles of the hours and the personalized classes (ADR-0038)", () => {
  it.each([
    ["/admin/horarios/academia", "Horario de la academia"],
    ["/admin/configuracion/cuentas", "Cuentas de admin"],
    ["/admin/configuracion/cuentas/6f1c2a4e/baja", "Cuentas de admin"],
    ["/admin/configuracion/bloqueadas", "Cuentas bloqueadas"],
    ["/admin/configuracion/auditoria", "Auditoría"],
    ["/admin/entrenadores/6f1c2a4e/horario", "Horario del entrenador"],
    ["/admin/personalizados", "Clases personalizadas"],
    ["/admin/personalizados/agendar", "Agendar clase"],
    ["/admin/personalizados/6f1c2a4e", "Clase personalizada"],
    ["/admin/personalizados/6f1c2a4e/mover", "Mover clase"],
    ["/deportista/clases/personalizadas", "Clases personalizadas"],
    ["/deportista/clases/personalizadas/agendar", "Agendar clase"],
  ])("%s is %s", (path, title) => expect(subpageTitle(path)).toBe(title));

  it("keeps the label of the section elsewhere", () => {
    expect(subpageTitle("/admin/entrenadores/6f1c2a4e")).toBeNull();
    expect(subpageTitle("/deportista/clases")).toBeNull();
  });
});

describe("page titles of the documents (ADR-0033)", () => {
  it.each([
    ["/deportista/documentos", "Mis documentos"],
    ["/entrenador/documentos", "Mis documentos"],
    ["/deportista/documentos/subir/6f1c2a4e", "Subir documento"],
    ["/entrenador/documentos/subir/6f1c2a4e", "Subir documento"],
    // The admin's say whose document it is under a title of their own.
    ["/admin/entrenadores/6f1c2a4e/documentos/subir/7a1c2a4e", null],
    ["/admin/documentos", null],
  ])("%s is %s", (path, title) => expect(subpageTitle(path)).toBe(title));
});

describe("page title of 'Mi cuenta' (ADR-0035)", () => {
  it.each(["/deportista/mi-cuenta", "/deportista/mi-cuenta/contacto", "/entrenador/mi-cuenta/datos", "/admin/mi-cuenta"])(
    "%s",
    (path) => expect(subpageTitle(path)).toBe("Mi cuenta"),
  );
});

describe("page titles of the athlete Pagos screens (S3)", () => {
  it("titles each Pagos screen as its artboard", () => {
    expect(subpageTitle("/deportista/pagos/historial")).toBe("Historial");
    expect(subpageTitle("/deportista/pagos/2031-03")).toBe("Pago de marzo");
    expect(subpageTitle("/deportista/pagos/2031-01/bre-b")).toBe("Pagar con Bre-B");
    expect(subpageTitle("/deportista/pagos/2031-01/comprobante")).toBe("Subir comprobante");
  });

  it("titles the admin receipt viewer", () => {
    expect(subpageTitle("/admin/pagos/6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60")).toBe("Revisar comprobante");
    expect(subpageTitle("/admin/pagos")).toBeNull();
    expect(subpageTitle("/admin/pagos/no-es-uuid")).toBeNull();
  });

  it("titles the admin schedule as its artboard, not as the 'Horarios' item", () => {
    expect(subpageTitle("/admin/horarios")).toBe("Grupos y horarios");
  });

  it("titles the coach's home as its artboard, not as the 'Inicio' item", () => {
    expect(subpageTitle("/entrenador")).toBe("Hoy");
    expect(subpageTitle("/entrenador/agenda")).toBeNull();
  });

  it("titles the profile of an athlete of the coach as its artboard", () => {
    expect(subpageTitle("/entrenador/deportistas/6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60")).toBe("Perfil");
    expect(subpageTitle("/entrenador/deportistas")).toBeNull();
  });

  it("leaves every other route to its navigation item", () => {
    expect(subpageTitle("/deportista/pagos")).toBeNull();
    expect(subpageTitle("/deportista/plan")).toBeNull();
    expect(subpageTitle("/deportista/pagos/2031-13")).toBeNull();
    expect(subpageTitle("/deportista/pagos/abc/bre-b")).toBeNull();
  });
});

describe("mobile bottom bar per role", () => {
  it("admin: Inicio, Deportistas, Pagos, Horarios (calendar) and Más of 'Admin · movil · *'", () => {
    expect(icons(BOTTOM_NAV_ITEMS.admin)).toEqual([
      ["Inicio", "home"],
      ["Deportistas", "users"],
      ["Pagos", "card"],
      ["Horarios", "calendar"],
      ["Más", "target"],
    ]);
    expect(BOTTOM_NAV_ITEMS.admin.filter((i) => i.href).map((i) => i.href)).toEqual([
      "/admin",
      "/admin/deportistas",
      "/admin/pagos",
      "/admin/horarios",
      "/admin/mas",
    ]);
    expect(MORE_HREF).toBe("/admin/mas");
  });

  it("admin 'Más': the list and icons of 'Estructura movil mas' (owner decision L55)", () => {
    expect(icons(MORE_ITEMS)).toEqual([
      ["Entrenadores", "user"],
      ["Paquetes", "list"],
      ["Personalizados", "calendar"],
      ["Documentos", "list"],
      ["Asistencia", "check"],
      ["Configuración", "target"],
      ["Mi cuenta", "user"],
    ]);
    expect(MORE_ITEMS.every((item) => item.href)).toBe(true);
  });

  it("coach and athlete: the same items as their side rail", () => {
    expect(BOTTOM_NAV_ITEMS.coach).toBe(NAV_ITEMS.coach);
    expect(BOTTOM_NAV_ITEMS.athlete).toBe(NAV_ITEMS.athlete);
  });
});
