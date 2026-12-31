import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

import type { Coach } from "@/lib/coaches/manage-coach";
import type { UpdateCoachAction, UpdateCoachResult } from "@/lib/coaches/schema";

import { CoachEdit, EDIT_ERROR, EDIT_FORBIDDEN, EDIT_NOT_FOUND } from "./coach-edit";

const coach: Coach = {
  id: "1",
  username: "lauraperez",
  firstName: "Laura",
  secondName: null,
  firstSurname: "Pérez",
  secondSurname: "Gil",
  docType: "CC",
  docNumber: "1023456789",
  photoPath: null,
  phone: "3105550103",
  status: "active",
  reason: null,
};

beforeEach(() => push.mockReset());

function setup(result: UpdateCoachResult = { status: "saved" }) {
  const updateAction = vi.fn<UpdateCoachAction>(async () => result);
  render(
    <CoachEdit
      coach={coach}
      photoUrl={null}
      updateAction={updateAction}
      savePhotoAction={vi.fn()}
      removePhotoAction={vi.fn()}
    />,
  );
  return updateAction;
}

const field = (label: string) => screen.getByLabelText(label, { exact: true });
async function save() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
  });
}

describe("CoachEdit ('Editar entrenador')", () => {
  it("starts with her data; what she signs in with is read-only (ADR-0006, ADR-0007)", () => {
    setup();
    expect(field("Primer nombre")).toHaveValue("Laura");
    expect(field("Segundo nombre")).toHaveValue("");
    expect(field("Segundo apellido")).toHaveValue("Gil");
    for (const [label, value] of [
      ["Tipo de documento", "CC · Cédula de ciudadanía"],
      ["Número de documento", "1023456789"],
      ["Usuario", "lauraperez"],
      ["Celular", "310 555 0103"],
    ]) {
      expect(field(label)).toHaveValue(value);
      expect(field(label)).toHaveAttribute("readonly");
    }
    expect(screen.getByRole("button", { name: "Agregar foto" })).toBeInTheDocument();
  });

  it("sends only the names and goes back to the list", async () => {
    const updateAction = setup();
    fireEvent.change(field("Primer nombre"), { target: { value: "Lorena" } });
    await save();
    expect(updateAction).toHaveBeenCalledExactlyOnceWith({
      firstName: "Lorena",
      secondName: "",
      firstSurname: "Pérez",
      secondSurname: "Gil",
    });
    expect(push).toHaveBeenCalledExactlyOnceWith("/admin/entrenadores");
  });

  it("shows an empty required name inline without calling the action", async () => {
    const updateAction = setup();
    fireEvent.change(field("Primer apellido"), { target: { value: " " } });
    await save();
    expect(field("Primer apellido")).toHaveAccessibleDescription("Escribe el primer apellido.");
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(updateAction).not.toHaveBeenCalled();
  });

  it.each([
    ["error", EDIT_ERROR],
    ["forbidden", EDIT_FORBIDDEN],
    ["not-found", EDIT_NOT_FOUND],
  ] as const)("explains %s and stays", async (status, message) => {
    setup({ status });
    await save();
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(push).not.toHaveBeenCalled();
  });
});
