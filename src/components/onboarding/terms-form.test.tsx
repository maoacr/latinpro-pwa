import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { alertsSeen, redirectingAction } from "@/lib/actions/test-support";
import { MESSAGES } from "@/lib/onboarding/schema";
import { nameValues } from "@/lib/people/full-name";

import { CONSENT_SERVER_ERROR, DECLARATION_LABEL, SENSITIVE_NOTE, TermsForm, type TermsFormProps } from "./terms-form";

// The Radix checkbox measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const DOCUMENTS: TermsFormProps["documents"] = [
  { kind: "terms", version: 1, title: "Términos y condiciones", body: "Texto pendiente de revisión legal." },
  {
    kind: "data_policy",
    version: 1,
    title: "Política de tratamiento de datos personales",
    body: "Texto pendiente de revisión legal.",
  },
];

function setup(props: Partial<TermsFormProps> = {}) {
  const action = vi.fn<TermsFormProps["action"]>().mockResolvedValue({ status: "error" });
  render(
    <TermsForm isMinor={false} variant="first" documents={DOCUMENTS} guardian={null} action={action} {...props} />,
  );
  return action;
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Aceptar y continuar" }));
  });
}

const check = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name }));

beforeEach(() => vi.clearAllMocks());

describe("TermsForm (S9, 'Primer ingreso · … · terminos')", () => {
  it("adult: two separate acceptances, no guardian fields and no email", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Términos y condiciones" })).toBeInTheDocument();
    expect(screen.getByText("Revisa y acepta los términos y la política de datos para continuar.")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getByRole("checkbox", { name: "Acepto los términos y condiciones" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Acepto la política de tratamiento de datos" })).toHaveAccessibleDescription(
      SENSITIVE_NOTE,
    );
    expect(screen.queryByLabelText(/acudiente/i)).toBeNull();
    expect(screen.queryByText(/correo/i)).toBeNull();
  });

  it("adult: shows both missing acceptances inline and in the summary without calling the action", async () => {
    const action = setup();
    await submit();
    const summary = screen.getByRole("alert");
    expect(within(summary).getByText("Revisa los campos marcados:")).toBeInTheDocument();
    expect(within(summary).getByRole("link", { name: `Términos y condiciones: ${MESSAGES.termsRequired}` })).toBeInTheDocument();
    expect(
      within(summary).getByRole("link", { name: `Política de tratamiento de datos: ${MESSAGES.dataPolicyRequired}` }),
    ).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Acepto los términos y condiciones" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(action).not.toHaveBeenCalled();
  });

  it("minor: collects the guardian data and the legal-representative declaration with the acceptance", async () => {
    const action = setup({ isMinor: true });
    expect(
      screen.getByText("Como la deportista es menor de edad, los términos los acepta su acudiente."),
    ).toBeInTheDocument();
    for (const label of ["Primer nombre", "Segundo nombre", "Primer apellido", "Segundo apellido", "Tipo de documento", "Número de documento", "Parentesco"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    await submit();
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Primer nombre")).toHaveAccessibleDescription(MESSAGES.firstNameRequired);
    expect(screen.getByLabelText("Primer apellido")).toHaveAccessibleDescription(MESSAGES.firstSurnameRequired);
    expect(screen.getByLabelText("Segundo nombre")).not.toHaveAttribute("aria-invalid");
    expect(
      screen.getByRole("link", { name: `Primer nombre del acudiente: ${MESSAGES.firstNameRequired}` }),
    ).toBeInTheDocument();
    expect(screen.getByText(MESSAGES.declarationRequired)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Primer nombre"), { target: { value: "Marta" } });
    fireEvent.change(screen.getByLabelText("Primer apellido"), { target: { value: "Gómez" } });
    fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "52123456" } });
    fireEvent.change(screen.getByLabelText("Parentesco"), { target: { value: "Madre" } });
    check("Acepto los términos como acudiente responsable");
    check("Autorizo el tratamiento de los datos de la deportista");
    check(DECLARATION_LABEL);
    await submit();
    expect(action).toHaveBeenCalledWith({
      termsAccepted: true,
      dataPolicyAccepted: true,
      guardianFirstName: "Marta",
      guardianSecondName: "",
      guardianFirstSurname: "Gómez",
      guardianSecondSurname: "",
      guardianDocType: "CC",
      guardianDocNumber: "52123456",
      guardianRelationship: "Madre",
      declarationAccepted: true,
    });
    expect(screen.getByRole("alert")).toHaveTextContent(CONSENT_SERVER_ERROR);
  });

  it("new version: the changes title and two checkboxes with the versions", () => {
    setup({
      variant: "new-version",
      documents: [{ ...DOCUMENTS[0], version: 2 }, DOCUMENTS[1]],
    });
    expect(screen.getByRole("heading", { level: 1, name: "Hay cambios en los términos" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Acepto la versión 2 de los términos y condiciones" })).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Acepto la versión 1 de la política de tratamiento de datos" }),
    ).toBeInTheDocument();
  });

  it.each([
    // Three words have two readings, so the guardian writes them again.
    ["Ana Ruiz Gómez", ["", "", "", ""]],
    ["Marta Gómez", ["Marta", "", "Gómez", ""]],
  ])("new version: %j, saved in one field, is asked in four", (savedName, expected) => {
    const none = { firstName: null, secondName: null, firstSurname: null, secondSurname: null };
    setup({
      isMinor: true,
      variant: "new-version",
      guardian: { name: nameValues(none, savedName), docType: "CC", docNumber: "123456", relationship: "Madre" },
    });
    expect(screen.getAllByRole("textbox", { name: /nombre|apellido/i })).toHaveLength(4);
    const shown = ["Primer nombre", "Segundo nombre", "Primer apellido", "Segundo apellido"].map(
      (name) => screen.getByRole<HTMLInputElement>("textbox", { name }).value,
    );
    expect(shown).toEqual(expected);
  });

  it("accepted: no alert, and busy until the next step opens", async () => {
    setup({ action: redirectingAction });
    const seen = alertsSeen();
    check("Acepto los términos y condiciones");
    check("Acepto la política de tratamiento de datos");
    await submit();
    expect(seen()).toEqual([]);
    expect(screen.getByRole("button", { name: "Aceptar y continuar" })).toBeDisabled();
  });

  it("without connection: the alert shows and she can try again", async () => {
    setup({ action: vi.fn().mockRejectedValue(new TypeError("Failed to fetch")) });
    check("Acepto los términos y condiciones");
    check("Acepto la política de tratamiento de datos");
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(CONSENT_SERVER_ERROR);
    expect(screen.getByRole("button", { name: "Aceptar y continuar" })).toBeEnabled();
  });

  it("shows the full text of both documents in a sheet", async () => {
    setup();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leer el texto completo" }));
    });
    const dialog = screen.getByRole("dialog", { name: "Texto completo" });
    expect(within(dialog).getByRole("heading", { name: "Política de tratamiento de datos personales" })).toBeInTheDocument();
    expect(within(dialog).getAllByText("Texto pendiente de revisión legal.")).toHaveLength(2);
    expect(within(dialog).getByRole("button", { name: "Entendido" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Volver" })).toBeInTheDocument();
  });
});
