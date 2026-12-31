import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push, success } = vi.hoisted(() => ({ push: vi.fn(), success: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({ toast: { success } }));

import {
  DOCUMENT_MESSAGES,
  type DeliveredDocument,
  type SaveDocumentAction,
  type SaveDocumentResult,
} from "@/lib/documents/document";
import type { Upload } from "@/lib/documents/upload";

import { CURRENT, REPLACED, REPLACE_TITLE, UPLOADED, UploadForm } from "./upload-form";
import { NOT_ASKED, UploadScreen } from "./upload-screen";
import { UPLOAD_ERROR } from "./use-document-upload";

const ID = "11111111-1111-4111-8111-111111111111";
const REQUEST = { id: "33333333-3333-4333-8333-333333333333", name: "Certificado médico" };
const DELIVERED: DeliveredDocument = {
  id: "d1", name: REQUEST.name, mimeType: "application/pdf", sizeBytes: 430_000, uploadedAt: "2026-12-30T15:00:00Z", byAcademy: false,
};
const MB = 1024 * 1024;
const PATH = (extension: string) => expect.stringMatching(new RegExp(`^${ID}/[0-9a-f-]{36}\\.${extension}$`));

function setup({ current = null, result = { status: "saved" } }: { current?: DeliveredDocument | null; result?: SaveDocumentResult } = {}) {
  const parts = {
    action: vi.fn<SaveDocumentAction>(async () => result),
    upload: vi.fn<Upload>(async () => "ok"),
    compress: vi.fn(async () => new Blob(["webp"], { type: "image/webp" })),
  };
  const screenOf = (mode: "visible" | "hidden" = "visible") => (
    <Activity mode={mode}>
      <UploadForm ownerId={ID} request={REQUEST} current={current} maxBytes={10 * MB} backHref="/lista" {...parts} />
    </Activity>
  );
  const { rerender } = render(screenOf());
  return { ...parts, visit: (mode: "visible" | "hidden") => rerender(screenOf(mode)) };
}

const fileOf = (name = "certificado_medico.pdf", type = "application/pdf", size = 2 * MB) => {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
};
const picker = () => screen.getByLabelText(/Elige un PDF o una foto/);
const choose = (file: File) => fireEvent.change(picker(), { target: { files: [file] } });
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  push.mockReset();
  success.mockReset();
});

describe("UploadForm ('Deportista · … · documentos subir')", () => {
  it("delivers the file of the requested document, whose name nobody types", async () => {
    const { action, upload, compress } = setup();
    expect(screen.getByRole("form", { name: REQUEST.name })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("Máximo 10 MB")).toBeInTheDocument();
    choose(fileOf());
    await press("Subir documento");
    expect(upload).toHaveBeenCalledExactlyOnceWith(PATH("pdf"), expect.any(File), expect.anything());
    expect(action).toHaveBeenCalledExactlyOnceWith({ inboxPath: PATH("pdf"), requestId: REQUEST.id, replace: false });
    expect(action.mock.calls[0][0].inboxPath).toBe(upload.mock.calls[0][0]);
    expect(compress).not.toHaveBeenCalled();
    expect(success).toHaveBeenCalledExactlyOnceWith(UPLOADED);
    expect(push).toHaveBeenCalledExactlyOnceWith("/lista");
  });

  it("sends a photo already resized, although the original is over the limit", async () => {
    const { upload } = setup();
    choose(fileOf("IMG_1.jpg", "image/jpeg", 14 * MB));
    await press("Subir documento");
    const [path, body] = upload.mock.calls[0];
    expect(path).toEqual(PATH("webp"));
    expect(body.type).toBe("image/webp");
  });

  it("asks for the file, with the focus on it", async () => {
    const { upload } = setup();
    await press("Subir documento");
    expect(picker()).toHaveFocus();
    expect(picker()).toHaveAccessibleDescription(DOCUMENT_MESSAGES.fileRequired);
    expect(upload).not.toHaveBeenCalled();
  });

  it.each([
    ["another format", fileOf("notas.docx", "application/msword"), DOCUMENT_MESSAGES.type],
    ["a heavy PDF", fileOf("grande.pdf", "application/pdf", 11 * MB), "El archivo pesa 11,0 MB; el máximo es 10,0 MB."],
  ])("refuses %s as soon as it is chosen", (_name, file, message) => {
    setup();
    choose(file);
    expect(picker()).toHaveAccessibleDescription(message);
    expect(screen.queryByText(file.name)).toBeNull();
  });

  it("shows the file it already has, and asks before replacing it", async () => {
    const { action, upload } = setup({ current: DELIVERED });
    expect(screen.getByRole("form")).toHaveTextContent(`${CURRENT}: PDF · 420 KB · 30 dic 2026`);
    choose(fileOf());
    await press("Subir documento");
    const dialog = screen.getByRole("alertdialog", { name: REPLACE_TITLE });
    expect(dialog).toHaveTextContent("Ya hay un archivo de «Certificado médico»");
    expect(upload).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Subir documento" })).toHaveFocus());
    expect(upload).not.toHaveBeenCalled();
    await press("Subir documento");
    await press("Reemplazar documento");
    expect(action).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ replace: true }));
    expect(success).toHaveBeenCalledExactlyOnceWith(REPLACED);
  });

  it("asks too when it was delivered from another device meanwhile", async () => {
    const { action } = setup({ result: { status: "exists" } });
    choose(fileOf());
    await press("Subir documento");
    expect(screen.getByRole("alertdialog", { name: REPLACE_TITLE })).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    action.mockResolvedValue({ status: "saved" });
    await press("Reemplazar documento");
    expect(push).toHaveBeenCalledOnce();
  });

  it("shows how much has gone, and lets her do nothing twice", async () => {
    const { upload } = setup();
    let finish: (outcome: "ok" | "error") => void = () => {};
    upload.mockImplementation((_path, _file, { onProgress }) => {
      onProgress(60);
      return new Promise((resolve) => (finish = resolve));
    });
    choose(fileOf());
    await press("Subir documento");
    expect(screen.getByRole("progressbar", { name: "Subida del documento" })).toHaveAttribute("aria-valuenow", "60");
    expect(screen.getByRole("button", { name: "Subiendo…" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Subiendo…");
    expect(picker()).toBeDisabled();
    await act(async () => finish("ok"));
    expect(push).toHaveBeenCalledOnce();
  });

  it("keeps the file when the connection fails, to try again", async () => {
    const { upload } = setup();
    upload.mockResolvedValueOnce("error");
    choose(fileOf());
    await press("Subir documento");
    expect(screen.getByRole("alert")).toHaveTextContent(UPLOAD_ERROR);
    expect(screen.getByRole("alert")).toHaveFocus();
    await press("Reintentar");
    expect(upload).toHaveBeenCalledTimes(2);
    expect(push).toHaveBeenCalledOnce();
  });

  it.each([
    ["invalid", "El archivo no es un PDF ni una foto"],
    ["not-requested", "La academia ya no pide este documento"],
  ] as const)("explains that the server answered %s", async (status, message) => {
    setup({ result: { status } });
    choose(fileOf());
    await press("Subir documento");
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(push).not.toHaveBeenCalled();
  });

  it("stops the upload of who leaves, and starts empty on the next visit", async () => {
    const { upload, action, visit } = setup();
    let signal: AbortSignal | undefined;
    let finish: (outcome: "ok" | "error") => void = () => {};
    upload.mockImplementation((_path, _file, options) => {
      signal = options.signal;
      return new Promise((resolve) => (finish = resolve));
    });
    choose(fileOf());
    await press("Subir documento");
    // Next hides the screen somebody leaves instead of removing it.
    visit("hidden");
    expect(signal?.aborted).toBe(true);
    await act(async () => finish("ok"));
    expect(action).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    visit("visible");
    expect(screen.queryByText("certificado_medico.pdf")).toBeNull();
    expect(screen.getByRole("button", { name: "Subir documento" })).toBeEnabled();
  });
});

describe("UploadScreen", () => {
  const screenOf = (requested: boolean) =>
    render(
      <UploadScreen
        ownerId={ID}
        requestId={REQUEST.id}
        items={[{ requestId: REQUEST.id, name: REQUEST.name, requested, document: null }]}
        maxBytes={10 * MB}
        action={vi.fn()}
        backHref="/lista"
      />,
    );

  it("has the form of what the academy asks", () => {
    screenOf(true);
    expect(screen.getByRole("form", { name: REQUEST.name })).toBeInTheDocument();
  });

  it("says when it is no longer asked, instead of leaving without a word", () => {
    screenOf(false);
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(NOT_ASKED.text);
    expect(screen.getByRole("link", { name: NOT_ASKED.back })).toHaveAttribute("href", "/lista");
  });
});
