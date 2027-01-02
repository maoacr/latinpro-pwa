import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { AdminHomeData } from "@/lib/home/admin-data";

import { AdminHome } from "./admin-home";

const sofia = { id: "a1", name: "Sofía Ramírez", isMinor: true };
const mateo = { id: "a2", name: "Mateo Gómez", isMinor: false };

const data = (change: Partial<AdminHomeData> = {}): AdminHomeData => ({
  date: "2027-01-07",
  activeAthletes: 124,
  toConfirm: 6,
  overdue: 9,
  today: { classes: 3, pending: 1, share: 82 },
  alerts: { minorMismatch: [], withoutPlan: [], withoutTerms: [] },
  locked: { accounts: [], networks: { count: 0, until: null } },
  withoutCoach: { count: 0, first: null },
  ...change,
});

describe("admin home", () => {
  it("shows the four indicators, each leading to its section", () => {
    render(<AdminHome data={data()} />);
    const items = within(screen.getByRole("list", { name: "Indicadores" })).getAllByRole("link");
    expect(items.map((item) => [item.textContent, item.getAttribute("href")])).toEqual([
      ["Deportistas activas124", "/admin/deportistas"],
      ["Por confirmar6", "/admin/pagos"],
      ["Pagos vencidos9", "/admin/pagos?vencidos=1"],
      ["Asistencia de hoy82 %3 clases · 1 por registrar", "/admin/asistencia"],
    ]);
  });

  it("has the designed note and shortcuts", () => {
    render(<AdminHome data={data()} />);
    expect(screen.getByText("6 comprobantes esperan confirmación.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Confirmar pagos" })).toHaveAttribute("href", "/admin/pagos");
    expect(screen.getByRole("link", { name: "Nueva deportista" })).toHaveAttribute("href", "/admin/deportistas/nueva");
  });

  it("says who each alert is about and where to fix it", () => {
    render(
      <AdminHome
        data={data({ alerts: { minorMismatch: [sofia, mateo], withoutPlan: [mateo], withoutTerms: [sofia] } })}
      />,
    );
    const alert = (text: string) => within(screen.getByText(text).closest("details")!);

    const mismatch = alert("La fecha de nacimiento de 2 deportistas no coincide con su marca de menor de edad.");
    expect(mismatch.getByText("Ya es mayor de edad y está marcada como menor.")).toBeInTheDocument();
    expect(mismatch.getByText("Es menor de edad y está marcada como adulta.")).toBeInTheDocument();
    expect(mismatch.getByText("Sofía Ramírez")).toHaveAttribute("href", "/admin/deportistas/a1");
    expect(alert("1 deportista aún no tiene un plan.").getByText("Mateo Gómez")).toHaveAttribute(
      "href",
      "/admin/deportistas/a2?tab=plan",
    );
    expect(alert("1 deportista no ha aceptado los términos vigentes.").getByText("Sofía Ramírez")).toBeInTheDocument();
  });

  it("says how many accounts and networks are locked, and leads to them (L97)", () => {
    const ana = { id: "c1", role: "coach" as const, name: "Ana Moreno", failures: 5, until: "2027-01-10T21:32:00Z" };
    const { rerender } = render(
      <AdminHome data={data({ toConfirm: 0, locked: { accounts: [ana], networks: { count: 1, until: "2027-01-10T21:40:00Z" } } })} />,
    );
    const notes = within(screen.getByRole("region", { name: "Avisos" }));
    expect(notes.getByText("1 cuenta bloqueada por intentos fallidos. 1 red bloqueada hasta las 16:40.")).toBeInTheDocument();
    expect(notes.getByRole("link", { name: "Ver las cuentas bloqueadas" })).toHaveAttribute("href", "/admin/configuracion/bloqueadas");
    rerender(<AdminHome data={data({ toConfirm: 0, locked: { accounts: [ana, { ...ana, id: "c2" }], networks: { count: 0, until: null } } })} />);
    expect(screen.getByText("2 cuentas bloqueadas por intentos fallidos.")).toBeInTheDocument();
  });

  it("says which personalized classes wait for a coach, and leads to them (L109)", () => {
    const { rerender } = render(<AdminHome data={data({ toConfirm: 0, withoutCoach: { count: 2, first: "2027-01-08" } })} />);
    const notes = within(screen.getByRole("region", { name: "Avisos" }));
    expect(notes.getByText("2 clases personalizadas no tienen entrenador. La primera es mañana.")).toBeInTheDocument();
    expect(notes.getByRole("link", { name: "Asignar entrenador a las clases personalizadas" })).toHaveAttribute("href", "/admin/personalizados");
    rerender(<AdminHome data={data({ toConfirm: 0, withoutCoach: { count: 1, first: "2027-01-11" } })} />);
    expect(screen.getByText("1 clase personalizada no tiene entrenador: es el lunes 11 de enero.")).toBeInTheDocument();
  });

  it("has no notes when nothing needs attention", () => {
    render(<AdminHome data={data({ toConfirm: 0, overdue: 0, today: { classes: 0, pending: 0, share: null } })} />);
    expect(screen.queryByRole("region", { name: "Avisos" })).toBeNull();
    expect(screen.getByRole("link", { name: /Asistencia de hoy/ })).toHaveTextContent("Sin clases");
  });
});
