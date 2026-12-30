import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { CreateCoachAction, CreateCoachResult } from "@/lib/coaches/schema";

import { CoachForm, FORBIDDEN_ERROR, SERVER_ERROR } from "./coach-form";

const field = (label: string) => screen.getByLabelText(label, { exact: true });
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Crear entrenador" }));
  });
}

function setup(result: CreateCoachResult = { status: "error" }) {
  const action = vi.fn<CreateCoachAction>(async () => result);
  render(<CoachForm action={action} />);
  return action;
}

function fillRequired() {
  fill("Primer nombre", "Laura");
  fill("Primer apellido", "Pérez");
  fill("Número de documento", "1023456789");
}

describe("CoachForm ('Admin · … · entrenador alta')", () => {
  it("asks only for the identity fields, second surname optional (ADR-0006)", () => {
    setup();
    expect(screen.getAllByRole("textbox")).toHaveLength(5);
    expect(field("Tipo de documento")).toHaveValue("CC");
    expect(field("Segundo apellido")).not.toHaveAttribute("aria-required");
    expect(screen.getByText("Los entrenadores siempre son adultos.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Es adulta")).toBeNull();
  });

  it("shows inline errors and the linked summary without calling the action", async () => {
    const action = setup();
    await submit();
    const summary = screen.getByRole("alert");
    expect(summary).toHaveFocus();
    expect(within(summary).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Primer nombre: Escribe el primer nombre.",
      "Primer apellido: Escribe el primer apellido.",
      "Número de documento: Escribe el número de documento.",
    ]);
    expect(field("Primer nombre")).toHaveAccessibleDescription("Escribe el primer nombre.");
    expect(action).not.toHaveBeenCalled();
  });

  it("sends the values and shows the credentials once, never the document", async () => {
    const action = setup({ status: "created", username: "lauraperez" });
    fillRequired();
    await submit();
    expect(action).toHaveBeenCalledExactlyOnceWith({
      firstName: "Laura",
      secondName: "",
      firstSurname: "Pérez",
      secondSurname: "",
      docType: "CC",
      docNumber: "1023456789",
    });
    expect(screen.getByRole("heading", { name: "Entrenador creado" })).toHaveFocus();
    expect(screen.getByText("lauraperez")).toBeInTheDocument();
    expect(screen.queryByText("1023456789")).toBeNull();
    expect(screen.queryByText(/acudiente/)).toBeNull();
    expect(screen.getByRole("link", { name: "Volver a entrenadores" })).toHaveAttribute(
      "href",
      "/admin/entrenadores",
    );
  });

  it("explains a duplicate document on its field", async () => {
    setup({ status: "duplicate" });
    fillRequired();
    await submit();
    expect(field("Número de documento")).toHaveAccessibleDescription(
      "Ya existe una cuenta con este tipo y número de documento.",
    );
  });

  it.each([
    ["error", SERVER_ERROR],
    ["forbidden", FORBIDDEN_ERROR],
  ] as const)("shows the server alert on %s and keeps the values", async (status, message) => {
    setup({ status });
    fillRequired();
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(field("Primer nombre")).toHaveValue("Laura");
  });
});
