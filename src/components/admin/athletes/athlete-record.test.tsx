import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import type { AthleteRecord } from "@/lib/athletes/record";

import { AthleteRecordCards, EMPTY_RECORD, MISSING, NO_EMERGENCY, STATE_NOTE, minorMismatch } from "./athlete-record";
import { AthleteTerms, PENDING_TEXT, TERMS_NOTE } from "./athlete-terms";
import { CANCEL } from "./pending-guardian-change";

const record: AthleteRecord = {
  birthDate: "2014-03-14",
  contact: { phone: "3105550101", address: "Calle 7 # 12 - 34", neighborhood: "Balmoral", city: "Fusagasugá" },
  emergency: { name: "Rosa Díaz", phone: "3105550104" },
  guardians: [
    { name: "Marta Ruiz", relationship: "Madre", phone: "3105550102", isMain: true },
    { name: "Julio Ríos", relationship: "Padre", phone: "3105550103", isMain: false },
  ],
  change: null,
  state: "complete",
};
const EMPTY: AthleteRecord = {
  birthDate: null,
  contact: { phone: null, address: null, neighborhood: null, city: null },
  emergency: null,
  guardians: [],
  change: null,
  state: "empty",
};

function show(change: Partial<AthleteRecord> = {}, isMinor = true, canChangeGuardian = false) {
  render(
    <AthleteRecordCards
      record={{ ...record, ...change }}
      name="Sofía Ramírez"
      isMinor={isMinor}
      canChangeGuardian={canChangeGuardian}
      cancelChange={async () => ({ status: "cancelled" })}
      today="2026-12-31"
      id="a1"
    />,
  );
  return screen.queryAllByRole("listitem").map((item) => item.textContent);
}

const links = () =>
  screen.queryAllByRole("link").map((link) => [link.getAttribute("aria-label"), link.getAttribute("href")]);

describe("AthleteRecordCards (ADR-0022, ADR-0036)", () => {
  it("shows who to call first, then her contact and her age", () => {
    expect(show()).toEqual([
      "AcudienteMarta RuizMadre · 310 555 0102",
      "Segundo acudienteJulio RíosPadre · 310 555 0103",
      "Celular de la deportista310 555 0101",
      "DirecciónCalle 7 # 12 - 34Balmoral, Fusagasugá",
      "Fecha de nacimiento14 de marzo de 2014 · 12 años",
    ]);
    expect(links()).toEqual([
      ["Corregir contacto de emergencia", "/admin/deportistas/a1/corregir/emergencia"],
      ["Llamar al contacto de emergencia", "tel:+573105550104"],
      ["Corregir acudientes", "/admin/deportistas/a1/corregir/acudiente"],
      ["Llamar a Marta Ruiz", "tel:+573105550102"],
      ["Llamar a Julio Ríos", "tel:+573105550103"],
      ["Corregir contacto", "/admin/deportistas/a1/corregir/contacto"],
      ["Llamar a Sofía Ramírez", "tel:+573105550101"],
    ]);
    expect(screen.getByRole("region", { name: "Acudientes" })).toHaveTextContent("Julio Ríos");
  });

  it("before her first login there is nothing to show, and it says why", () => {
    expect(show(EMPTY)).toEqual([]);
    expect(screen.getByText(EMPTY_RECORD)).toBeInTheDocument();
    expect(links().map(([name]) => name)).toEqual(["Agregar contacto de emergencia", "Agregar contacto"]);
  });

  it.each(["preloaded", "in-progress"] as const)("%s: says it, and marks what is missing", (state) => {
    const rows = show({ ...EMPTY, birthDate: "2014-03-14", state });
    expect(screen.getByText(STATE_NOTE[state]!)).toBeInTheDocument();
    expect(rows.filter((row) => row?.endsWith(MISSING))).toHaveLength(2);
    expect(screen.getByText(NO_EMERGENCY)).toBeInTheDocument();
    // There is no main guardian to correct, and while she fills it in, nothing is.
    expect(links().map(([name]) => name)).toEqual(
      state === "preloaded" ? ["Agregar contacto de emergencia", "Corregir contacto"] : [],
    );
  });

  it("another main guardian is asked for from here, and while it waits there is nothing else to ask (L102)", () => {
    show({}, true, true);
    expect(screen.getByRole("link", { name: /acudiente principal/ })).toHaveAttribute("href", "/admin/deportistas/a1/acudiente");
  });

  it("the change that waits stays next to the guardians of now, who go on", () => {
    const [marta, julio] = record.guardians.map((guardian, index) => ({ ...guardian, id: `g${index}` }));
    const rows = show({
      change: {
        id: "c1",
        next: { name: julio.name, relationship: julio.relationship, phone: julio.phone },
        stays: marta,
        leaves: [],
        requestedAt: "2027-01-03T15:32:00Z",
        requestedBy: "Ada Silva",
      },
    });
    expect(rows).toContain("AcudienteMarta RuizMadre · 310 555 0102");
    const card = screen.getByRole("region", { name: "Acudientes" });
    expect(card).toHaveTextContent("Cambio pendiente");
    expect(card).toHaveTextContent("Marta Ruiz queda como segundo acudiente.");
    expect(within(card).getByRole("button", { name: CANCEL })).toBeInTheDocument();
  });

  it("an adult has no guardian row", () => {
    expect(show({ birthDate: "1990-05-05", guardians: [] }, false).join()).not.toContain("Acudiente");
  });

  it("warns when the birth date contradicts the mark of minor", () => {
    show({ birthDate: "1990-05-05" });
    expect(screen.getByText(minorMismatch(true))).toBeInTheDocument();
  });
});

describe("AthleteTerms ('ficha terminos', ADR-0021)", () => {
  it("shows version, date and who accepted, and what is pending; nobody accepts from here", () => {
    render(
      <AthleteTerms
        rows={[
          { kind: "terms", version: 2, title: "Términos y condiciones", accepted: null },
          {
            kind: "terms",
            version: 1,
            title: "Términos y condiciones",
            accepted: { acceptedAt: "2027-01-03T15:32:00Z", guardian: { name: "Carlos Ramírez", relationship: "Padre" } },
          },
        ]}
      />,
    );
    const [pending, accepted] = screen.getAllByRole("listitem");
    expect(pending).toHaveTextContent(`Términos y condiciones · versión 2${PENDING_TEXT}Pendiente`);
    expect(accepted).toHaveTextContent(/versión 1Aceptados el 3 de enero de 2027.* · por el acudiente Carlos Ramírez \(Padre\)Aceptada$/);
    expect(screen.getByRole("note")).toHaveTextContent(TERMS_NOTE);
    expect(within(document.body).queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
