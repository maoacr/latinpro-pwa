import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push, success } = vi.hoisted(() => ({ push: vi.fn(), success: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({ toast: { success, error: vi.fn() } }));

import { PASSWORD_HINT } from "@/components/admin/athletes/credentials-card";
import type { AccountDocument, CorrectDocumentAction, CorrectDocumentResult, DocumentRole } from "@/lib/accounts/document";
import { IDENTITY_MESSAGES } from "@/lib/accounts/identity-schema";

import { DOCUMENT_SAVED, DOCUMENT_UNCHANGED, DocumentForm, NEW_NUMBER_TEXT, SAME_NUMBER_TEXT } from "./document-form";

const BACK = { href: "/admin/deportistas/1", label: "Volver al perfil" };

beforeEach(() => {
  push.mockReset();
  success.mockReset();
});

function setup({
  role = "athlete",
  current = { docType: "RC", docNumber: "1072345678" },
  result = { status: "saved" },
}: { role?: DocumentRole; current?: AccountDocument; result?: CorrectDocumentResult } = {}) {
  const action = vi.fn<CorrectDocumentAction>(async () => result);
  render(
    <DocumentForm role={role} name="Sofía Ramírez" username="sofiaramirez" current={current} back={BACK} action={action} />,
  );
  return action;
}

const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const dialog = () => screen.getByRole("alertdialog", { name: "¿Corregir el documento de Sofía Ramírez?" });

describe("DocumentForm ('Corregir documento', L86)", () => {
  it("starts with the current document in view", () => {
    setup();
    expect(screen.getByRole("region", { name: "Documento" })).toHaveTextContent("Registro civil · 1072345678");
    expect(screen.getByLabelText("Tipo de documento")).toHaveValue("RC");
    expect(screen.getByLabelText("Número de documento")).toHaveValue("1072345678");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(screen.queryByLabelText("Primer nombre")).toBeNull();
  });

  it("offers a coach no RC (L83)", () => {
    setup({ role: "coach", current: { docType: "CC", docNumber: "1023456789" } });
    expect(screen.getAllByRole("option").map((option) => option.getAttribute("value"))).toEqual(["CC", "TI"]);
  });

  it("asks nothing when the document is the same, or is not one", async () => {
    const action = setup();
    await press("Corregir documento");
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(screen.getByLabelText("Número de documento")).toHaveAccessibleDescription(DOCUMENT_UNCHANGED);
    change("Número de documento", "12.345");
    expect(screen.getByLabelText("Número de documento")).toHaveAccessibleDescription("");
    await press("Corregir documento");
    expect(screen.getByLabelText("Número de documento")).toHaveAccessibleDescription(IDENTITY_MESSAGES.docNumberDigits);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("with a new number, says that the password changes and hands over the credentials", async () => {
    const action = setup();
    change("Número de documento", " 1072345679 ");
    await press("Corregir documento");
    expect(dialog()).toHaveAccessibleDescription(NEW_NUMBER_TEXT);
    expect(within(dialog()).getAllByRole("definition").map((line) => line.textContent)).toEqual([
      "Registro civil · 1072345678",
      "Registro civil · 1072345679",
    ]);
    expect(action).not.toHaveBeenCalled();
    await press("Confirmar");
    expect(action).toHaveBeenCalledExactlyOnceWith({ docType: "RC", docNumber: "1072345679" });
    expect(screen.getByRole("heading", { name: DOCUMENT_SAVED })).toHaveFocus();
    expect(screen.getByRole("region", { name: "Credenciales de acceso" })).toHaveTextContent("sofiaramirez");
    expect(screen.getByText(PASSWORD_HINT)).toBeInTheDocument();
    expect(screen.queryByText(/1072345679/)).toBeNull();
    expect(screen.getByRole("link", { name: "Volver al perfil" })).toHaveAttribute("href", BACK.href);
    expect(push).not.toHaveBeenCalled();
  });

  it("starts again from the document of today on the next visit", async () => {
    const action: CorrectDocumentAction = async () => ({ status: "saved" });
    const screenOf = (mode: "visible" | "hidden", docNumber: string) => (
      <Activity mode={mode}>
        <DocumentForm role="athlete" name="Sofía Ramírez" username="sofiaramirez" current={{ docType: "TI", docNumber }} back={BACK} action={action} />
      </Activity>
    );
    const { rerender } = render(screenOf("visible", "1072345678"));
    change("Número de documento", "1072345679");
    await press("Corregir documento");
    await press("Confirmar");
    // The page is read again after the change, and the card stays.
    rerender(screenOf("visible", "1072345679"));
    expect(screen.getByRole("heading", { name: DOCUMENT_SAVED })).toBeInTheDocument();
    rerender(screenOf("hidden", "1072345679"));
    rerender(screenOf("visible", "1072345679"));
    expect(screen.queryByRole("heading", { name: DOCUMENT_SAVED })).toBeNull();
    expect(screen.getByLabelText("Número de documento")).toHaveValue("1072345679");
  });

  it("from RC to TI with the same number, says that the password stays and goes back", async () => {
    const action = setup();
    change("Tipo de documento", "TI");
    await press("Corregir documento");
    expect(dialog()).toHaveAccessibleDescription(SAME_NUMBER_TEXT);
    await press("Confirmar");
    expect(action).toHaveBeenCalledExactlyOnceWith({ docType: "TI", docNumber: "1072345678" });
    expect(success).toHaveBeenCalledExactlyOnceWith(DOCUMENT_SAVED);
    expect(push).toHaveBeenCalledExactlyOnceWith(BACK.href);
  });

  it("goes back to the form without changing anything", async () => {
    const action = setup();
    change("Tipo de documento", "TI");
    screen.getByRole("button", { name: "Corregir documento" }).focus();
    await press("Corregir documento");
    await press("Volver");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "Corregir documento" })).toHaveFocus());
    expect(screen.getByLabelText("Tipo de documento")).toHaveValue("TI");
    expect(action).not.toHaveBeenCalled();
  });

  it("shows a repeated document on its field, and moves the focus there", async () => {
    setup({ result: { status: "duplicate" } });
    change("Número de documento", "1072345679");
    await press("Corregir documento");
    await press("Confirmar");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByLabelText("Número de documento")).toHaveAccessibleDescription(IDENTITY_MESSAGES.duplicate);
    // The dialog gives the focus back a moment later, and must not take it from the message.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.getByRole("alert")).toHaveFocus();
  });

  it.each([
    ["error", /Todo sigue como antes/],
    ["forbidden", /No tienes permiso/],
    ["not-found", /No encontramos/],
  ] as const)("explains %s and keeps what was written", async (status, message) => {
    setup({ result: { status } });
    change("Número de documento", "1072345679");
    await press("Corregir documento");
    await press("Confirmar");
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Número de documento")).toHaveValue("1072345679");
  });
});
