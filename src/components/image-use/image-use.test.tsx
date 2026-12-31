import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push, refresh: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

import { ImageUseAnswerForm } from "@/components/account/image-use";
import { ImageUseForm, type ImageUseFormProps, LATER, LEAD } from "@/components/onboarding/image-use-form";
import { alertsSeen, redirectingAction } from "@/lib/actions/test-support";
import { IMAGE_MESSAGES, type ImageUse } from "@/lib/image-use/answer";

import { ImageUseCard } from "./image-use-card";
import {
  IMAGE_ERROR,
  MISMATCH_TEXT,
  NO_GUARDIAN_NOTE,
  NO_HISTORY,
  NO_LABEL,
  OPINION_LABEL,
  OPTIONAL_NOTE,
  STATE_TEXT,
  YES_LABEL,
  declarationLabel,
} from "./words";

const document_ = { id: "00000000-0000-4000-8000-000000000001", version: 1, title: "Permiso para usar fotos y videos", body: "Texto provisional" };
const guardian = { name: "Marta Gómez", relationship: "Madre" };
const DECLARATION = declarationLabel("Marta Gómez (Madre)");
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
const check = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name }));

beforeEach(() => vi.clearAllMocks());

function setup(props: Partial<ImageUseFormProps> = {}) {
  const action = vi.fn<ImageUseFormProps["action"]>().mockResolvedValue({ status: "error" });
  const laterAction = vi.fn<ImageUseFormProps["laterAction"]>(redirectingAction);
  render(
    <ImageUseForm answeredBy="guardian" guardian={guardian} document={document_} reason={null} action={action} laterAction={laterAction} {...props} />,
  );
  return { action, laterAction };
}

describe("the question in the first login (ADR-0040)", () => {
  it("a minor: a yes and a no, none chosen before, apart from the terms and optional", async () => {
    const { action } = setup();
    expect(screen.getByText(LEAD.guardian)).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(2);
    for (const radio of radios) expect(radio).not.toBeChecked();
    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription(OPTIONAL_NOTE.guardian);
    expect(screen.queryByRole("checkbox")).toBeNull();

    await press("Guardar respuesta");
    expect(within(screen.getByRole("alert")).getByRole("link")).toHaveTextContent(`Respuesta: ${IMAGE_MESSAGES.answerRequired}`);
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(action).not.toHaveBeenCalled();
  });

  it("a minor's yes asks for the guardian who accepted the terms and for her opinion", async () => {
    const { action } = setup();
    choose(YES_LABEL.guardian);
    await press("Guardar respuesta");
    expect(screen.getByRole("checkbox", { name: DECLARATION })).toHaveAccessibleDescription(IMAGE_MESSAGES.declarationRequired);
    expect(screen.getByRole("checkbox", { name: OPINION_LABEL })).toHaveAccessibleDescription(IMAGE_MESSAGES.opinionRequired);
    expect(action).not.toHaveBeenCalled();
    check(DECLARATION);
    check(OPINION_LABEL);
    await press("Guardar respuesta");
    expect(action).toHaveBeenCalledWith({ documentId: document_.id, answer: "yes", declarationAccepted: true, opinionHeard: true });
    expect(screen.getByRole("alert")).toHaveTextContent(IMAGE_ERROR);
  });

  it("a no needs nothing else, and a success shows no alert", async () => {
    const action = vi.fn<ImageUseFormProps["action"]>(redirectingAction);
    setup({ action });
    choose(NO_LABEL);
    expect(screen.queryByRole("checkbox")).toBeNull();
    const alerts = alertsSeen();
    await press("Guardar respuesta");
    expect(action).toHaveBeenCalledWith(expect.objectContaining({ answer: "no" }));
    expect(alerts()).toEqual([]);
  });

  it("'Responder después' goes on without an answer", async () => {
    const { action, laterAction } = setup();
    const alerts = alertsSeen();
    await press(LATER);
    expect(laterAction).toHaveBeenCalledOnce();
    expect(action).not.toHaveBeenCalled();
    expect(alerts()).toEqual([]);
  });

  it("an adult decides for herself", async () => {
    const { action } = setup({ answeredBy: "athlete" });
    choose(YES_LABEL.athlete);
    expect(screen.queryByRole("checkbox")).toBeNull();
    await press("Guardar respuesta");
    expect(action).toHaveBeenCalledWith(expect.objectContaining({ answer: "yes" }));
  });

  it("without a guardian who accepted the terms nobody can say yes, and a no is possible", () => {
    setup({ guardian: null });
    expect(screen.getByRole("radio", { name: YES_LABEL.guardian })).toBeDisabled();
    expect(screen.getByRole("radio", { name: NO_LABEL })).toBeEnabled();
    expect(screen.getByText(NO_GUARDIAN_NOTE)).toBeInTheDocument();
  });

  it("shows the full text with its version, and why it is asked again", async () => {
    setup({ reason: "El texto cambió desde la última respuesta." });
    expect(screen.getByText("El texto cambió desde la última respuesta.")).toBeInTheDocument();
    await press("Leer el texto completo");
    const dialog = await screen.findByRole("dialog", { name: "Texto completo" });
    expect(dialog).toHaveTextContent("Permiso para usar fotos y videosVersión 1Texto provisional");
  });
});

describe("'Mi cuenta'", () => {
  it("withdraws with a no and goes back", async () => {
    const saveAction = vi.fn(async () => ({ status: "saved" as const }));
    render(<ImageUseAnswerForm answeredBy="guardian" guardian={guardian} document={document_} isAnswered saveAction={saveAction} />);
    expect(screen.getByRole("heading", { name: "Cambiar la respuesta" })).toBeInTheDocument();
    await press("Guardar");
    expect(within(screen.getByRole("alert")).getByRole("link")).toHaveTextContent(IMAGE_MESSAGES.answerRequired);
    choose(NO_LABEL);
    await press("Guardar");
    expect(saveAction).toHaveBeenCalledWith(expect.objectContaining({ documentId: document_.id, answer: "no" }));
    expect(push).toHaveBeenCalledWith("/deportista/mi-cuenta");
  });
});

describe("ImageUseCard", () => {
  const entry = { id: 1, authorized: true, answeredAt: "2027-01-03T15:32:00Z", version: 1, guardian };
  const use: ImageUse = {
    answer: "withdrawn",
    document: document_,
    history: [{ ...entry, id: 2, authorized: false, guardian: null }, entry],
    answeredBy: "guardian",
    guardian,
  };

  it("the admin reads what counts and every answer, and answers nothing", () => {
    render(<ImageUseCard audience="admin" use={use} />);
    expect(screen.getByText("Permiso retirado")).toBeInTheDocument();
    expect(screen.getByText(STATE_TEXT.admin.withdrawn)).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^Respondieron que no el .*Versión 1 del texto$/),
      expect.stringMatching(/^Marta Gómez \(Madre\) autorizó el 3 de enero de 2027/),
    ]);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("no answer is a no, and says when the academy has to correct her mark", () => {
    render(<ImageUseCard audience="admin" use={{ ...use, answer: "none", history: [], answeredBy: "academy" }} />);
    expect(screen.getByText("Sin respuesta")).toBeInTheDocument();
    expect(screen.getByText(STATE_TEXT.admin.none)).toBeInTheDocument();
    expect(screen.getByText(MISMATCH_TEXT.admin)).toBeInTheDocument();
    expect(screen.getByText(NO_HISTORY)).toBeInTheDocument();
  });
});
