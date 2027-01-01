import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { redirectingAction } from "@/lib/actions/test-support";
import { MESSAGES, OTHER_GUARDIAN } from "@/lib/onboarding/schema";

import { DECLARATION_LABEL, SENSITIVE_NOTE } from "./acceptance-sheet";
import { CORRECT } from "./consent-guardian";
import {
  CHANGE_CANCELLED,
  CHANGE_CHANGED,
  CHANGE_ERROR,
  GO_ON,
  GuardianChangeForm,
  type GuardianChangeFormProps,
  LATER,
  NOT_RIGHT,
  PHOTOS_NOTE,
  emergencyNote,
} from "./guardian-change-form";
import { LOAD_CURRENT } from "./terms-form";

// The Radix checkbox measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const marta = { id: "g1", name: "Marta Gómez", relationship: "Madre", phone: "3100000001", isMain: true };
const DOCUMENTS: GuardianChangeFormProps["documents"] = [
  { kind: "terms", version: 1, title: "Términos y condiciones", body: "Texto pendiente de revisión legal." },
  { kind: "data_policy", version: 1, title: "Política de tratamiento de datos personales", body: "Texto pendiente." },
];
const SEEN = { isMinor: true, documents: [], guardians: [] };
const ACCEPT = "Aceptar y continuar";

function setup(props: Partial<GuardianChangeFormProps> = {}) {
  const action = vi.fn<GuardianChangeFormProps["action"]>().mockResolvedValue({ status: "error" });
  const laterAction = vi.fn<GuardianChangeFormProps["laterAction"]>().mockResolvedValue({ status: "error" });
  render(
    <GuardianChangeForm
      change={{ id: "c1", next: { name: "Carlos Ramírez", relationship: "Padre", phone: "3105550199" }, stays: null, leaves: [marta] }}
      prefill={{
        name: { firstName: "Carlos", secondName: "", firstSurname: "Ramírez", secondSurname: "" },
        docType: "",
        docNumber: "",
        relationship: "Padre",
      }}
      emergencyName={null}
      documents={DOCUMENTS}
      seen={SEEN}
      action={action}
      laterAction={laterAction}
      {...props}
    />,
  );
  return { action, laterAction };
}

const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
function complete() {
  fill("Tipo de documento", "CC");
  fill("Número de documento", "79456123");
  for (const box of screen.getAllByRole("checkbox")) fireEvent.click(box);
}

beforeEach(() => vi.clearAllMocks());

describe("GuardianChangeForm (L102)", () => {
  it("says who will be the main one, what happens with the one of now, and nothing is ticked before", () => {
    setup({ emergencyName: "Marta Gómez" });
    expect(screen.getByText(/^Carlos Ramírez \(Padre\) será el acudiente principal/)).toBeInTheDocument();
    for (const text of ["Marta Gómez deja de ser acudiente.", emergencyNote("Marta Gómez"), PHOTOS_NOTE, NOT_RIGHT, SENSITIVE_NOTE]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    // The academy wrote the name already: it opens only to correct it.
    expect(screen.queryByLabelText("Primer nombre")).toBeNull();
    expect(screen.getByRole("button", { name: CORRECT })).toBeInTheDocument();
    expect(screen.getByLabelText("Número de documento")).toHaveValue("");
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(3);
    for (const box of boxes) expect(box).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: DECLARATION_LABEL })).toBeInTheDocument();
  });

  it("without the document or the declaration nothing is accepted", async () => {
    const { action } = setup();
    await press(ACCEPT);
    for (const message of [MESSAGES.docNumberRequired, MESSAGES.declarationRequired, MESSAGES.termsRequired]) {
      expect(screen.getByRole("link", { name: new RegExp(message) })).toBeInTheDocument();
    }
    expect(action).not.toHaveBeenCalled();
  });

  it("accepts with the document, and goes on without an alert", async () => {
    const action = vi.fn<GuardianChangeFormProps["action"]>().mockImplementation(redirectingAction);
    setup({ action });
    complete();
    await press(ACCEPT);
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sends the change that was on the screen, with what it showed", async () => {
    const { action } = setup();
    complete();
    await press(ACCEPT);
    expect(action).toHaveBeenCalledWith(
      "c1",
      expect.objectContaining({ guardianId: OTHER_GUARDIAN, guardianFirstName: "Carlos", guardianDocNumber: "79456123", declarationAccepted: true }),
      SEEN,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(CHANGE_ERROR);
    expect(screen.getByLabelText("Número de documento")).toHaveValue("79456123");
  });

  it.each([
    ["changed", CHANGE_CHANGED, LOAD_CURRENT],
    ["cancelled", CHANGE_CANCELLED, GO_ON],
  ] as const)("%s meanwhile: says that nothing was accepted and how to go on", async (status, text, button) => {
    setup({ action: vi.fn<GuardianChangeFormProps["action"]>().mockResolvedValue({ status }) });
    complete();
    await press(ACCEPT);
    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("button", { name: button })).toBeInTheDocument();
  });

  it("can be left for later without writing anything", async () => {
    const { action, laterAction } = setup();
    await press(LATER);
    expect(laterAction).toHaveBeenCalledWith("c1");
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(CHANGE_ERROR);
  });
});
