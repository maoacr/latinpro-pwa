import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CreateCoachAction, CreateCoachResult } from "@/lib/coaches/schema";

import { choosePhoto, stubPhotoBrowserApis } from "@/components/photos/testing";
import { PHOTO_FIELD } from "@/lib/photos/photo";

import { CoachForm, FORBIDDEN_ERROR, PHOTO_FAILED, SERVER_ERROR } from "./coach-form";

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
    expect(within(field("Tipo de documento")).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "CC · Cédula de ciudadanía",
      "TI · Tarjeta de identidad",
    ]);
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
    expect(action).toHaveBeenCalledExactlyOnceWith(
      {
        firstName: "Laura",
        secondName: "",
        firstSurname: "Pérez",
        secondSurname: "",
        docType: "CC",
        docNumber: "1023456789",
      },
      undefined,
    );
    expect(screen.getByRole("heading", { name: "Entrenador creado" })).toHaveFocus();
    expect(screen.getByText("lauraperez")).toBeInTheDocument();
    expect(screen.queryByText("1023456789")).toBeNull();
    expect(screen.queryByText(/acudiente/)).toBeNull();
    expect(screen.getByRole("link", { name: "Volver a entrenadores" })).toHaveAttribute(
      "href",
      "/admin/entrenadores",
    );
  });

  it("starts empty on the next visit, also after creating a coach", async () => {
    const action: CreateCoachAction = async () => ({ status: "created", username: "lauraperez" });
    // Next hides the screen somebody leaves instead of removing it.
    const screenOf = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <CoachForm action={action} />
      </Activity>
    );
    const { rerender } = render(screenOf("visible"));
    fillRequired();
    await submit();
    expect(screen.getByRole("heading", { name: "Entrenador creado" })).toBeInTheDocument();
    rerender(screenOf("hidden"));
    rerender(screenOf("visible"));
    expect(screen.queryByText("lauraperez")).toBeNull();
    expect(field("Primer nombre")).toHaveValue("");
    expect(field("Número de documento")).toHaveValue("");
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

  describe("photo (optional, ADR-0022)", () => {
    beforeEach(stubPhotoBrowserApis);
    afterEach(() => vi.unstubAllGlobals());

    async function usePhoto() {
      await choosePhoto();
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Usar foto" }));
      });
    }

    it("keeps the photo until the coach is created and sends both together", async () => {
      const action = setup({ status: "created", username: "lauraperez" });
      fillRequired();
      await usePhoto();
      expect(action).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Cambiar foto" })).toBeInTheDocument();
      await submit();
      expect(action.mock.calls[0][1]?.get(PHOTO_FIELD)).toBeInstanceOf(Blob);
      expect(screen.queryByText(PHOTO_FAILED)).toBeNull();
    });

    it("can be taken out before creating the coach", async () => {
      const action = setup({ status: "created", username: "lauraperez" });
      fillRequired();
      await usePhoto();
      fireEvent.click(screen.getByRole("button", { name: "Quitar foto" }));
      await act(async () => {
        fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Quitar foto" }));
      });
      await submit();
      expect(action.mock.calls[0][1]).toBeUndefined();
    });

    it("still shows the credentials when only the photo fails", async () => {
      setup({ status: "created", username: "lauraperez", photoFailed: true });
      fillRequired();
      await usePhoto();
      await submit();
      expect(screen.getByRole("alert")).toHaveTextContent(PHOTO_FAILED);
      expect(screen.getByText("lauraperez")).toBeInTheDocument();
    });
  });
});
