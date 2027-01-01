import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { AuditEntry } from "@/lib/audit/describe";
import { AUDIT_PATH, type AuditFilters } from "@/lib/audit/filters";

import { AuditLink } from "./audit-link";
import { AuditLog } from "./audit-log";

const NONE: AuditFilters = { area: null, q: "", from: "", to: "", page: 1 };
const ENTRY: AuditEntry = {
  id: 7,
  title: "Ada Silva cambió un paquete",
  about: "Plan 8",
  when: "12 ene, 15:05",
  lines: [{ label: "Precio", from: "$120.000", text: "$130.000" }],
};

const show = (filters: Partial<AuditFilters> = {}, entries: AuditEntry[] = [ENTRY], hasMore = false) =>
  render(<AuditLog filters={{ ...NONE, ...filters }} entries={entries} hasMore={hasMore} />);

afterEach(cleanup);

describe("AuditLog (ADR-0036, L99)", () => {
  it("says who, what, when, and the value before and after", () => {
    show();
    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent("Ada Silva cambió un paquete");
    expect(row).toHaveTextContent("Plan 8 · 12 ene, 15:05");
    expect(row).toHaveTextContent("Precio: $120.000 pasó a $130.000");
  });

  it("folds a long step and a long list of names", () => {
    const lines = Array.from({ length: 7 }, (_, index) => ({ label: `Campo ${index}`, text: "x" }));
    show({}, [{ ...ENTRY, lines }, { ...ENTRY, id: 8, lines: [{ label: "Asiste", text: "6 deportistas", more: "Sofía, Ana" }] }]);
    const [first, second] = screen.getAllByRole("listitem");
    expect(within(first).getByText("Ver 2 más").closest("details")).toHaveTextContent("Campo 5: x");
    expect(within(second).getByText("Ver nombres").closest("details")).toHaveTextContent("Sofía, Ana");
  });

  it("keeps the other filters in each section, and in the search the section", () => {
    const { container } = show({ area: "payments", q: "sofía", from: "2027-01-01", page: 2 });
    const sections = screen.getByRole("group", { name: "Sección" });
    expect(within(sections).getByText("Pagos")).toHaveAttribute("aria-current", "true");
    expect(within(sections).getByText("Asistencia")).toHaveAttribute(
      "href",
      `${AUDIT_PATH}?seccion=asistencia&q=sof%C3%ADa&desde=2027-01-01`,
    );
    expect(screen.getByLabelText("Persona")).toHaveValue("sofía");
    expect(screen.getByLabelText("Desde")).toHaveValue("2027-01-01");
    expect(container.querySelector('input[name="seccion"]')).toHaveValue("pagos");
  });

  it("goes back and forth", () => {
    show({ page: 2 }, [ENTRY], true);
    const pages = screen.getByRole("navigation", { name: "Páginas" });
    expect(within(pages).getByText("Más recientes")).toHaveAttribute("href", AUDIT_PATH);
    expect(within(pages).getByText("Anteriores")).toHaveAttribute("href", `${AUDIT_PATH}?pagina=3`);
  });

  it("offers to clear the filters when nothing matches", () => {
    show({ q: "nadie" }, []);
    expect(screen.getByRole("heading", { name: "Sin resultados" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Limpiar filtros" })).toHaveAttribute("href", AUDIT_PATH);
  });

  it("is empty without filters to clear", () => {
    show({}, []);
    expect(screen.getByRole("heading", { name: "Aún no hay cambios" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Limpiar filtros" })).not.toBeInTheDocument();
  });
});

describe("AuditLink", () => {
  it("is the way in from Configuración", () => {
    render(<AuditLink />);
    expect(screen.getByRole("link", { name: "Ver los cambios" })).toHaveAttribute("href", AUDIT_PATH);
  });
});
