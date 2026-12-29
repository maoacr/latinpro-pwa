import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RECEIPT_TYPE_ERROR } from "@/lib/payments/athlete";

import {
  RECEIPT_FUTURE_DATE,
  RECEIPT_INVALID,
  RECEIPT_REQUIRED,
  RECEIPT_SUBMIT_ERROR,
  ReceiptUpload,
  type ReceiptUploadProps,
} from "./receipt-upload";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const MB = 1024 * 1024;

function setup(props: Partial<ReceiptUploadProps> = {}) {
  const upload = vi.fn<NonNullable<ReceiptUploadProps["upload"]>>().mockResolvedValue("ok");
  const submitAction = vi.fn<ReceiptUploadProps["submitAction"]>().mockResolvedValue({ status: "submitted" });
  const compress = vi.fn<NonNullable<ReceiptUploadProps["compress"]>>(async () => new Blob(["webp"], { type: "image/webp" }));
  const onSubmitted = vi.fn();
  const discardAction = vi.fn<NonNullable<ReceiptUploadProps["discardAction"]>>().mockResolvedValue(undefined);
  render(
    <ReceiptUpload
      userId="u1"
      period="2031-01-01"
      amountCop={180000}
      maxBytes={5 * MB}
      today="2031-01-06"
      upload={upload}
      compress={compress}
      submitAction={submitAction}
      onSubmitted={onSubmitted}
      discardAction={discardAction}
      {...props}
    />,
  );
  return { upload, submitAction, compress, onSubmitted, discardAction };
}

const fileOf = (name: string, type: string, size: number) => {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
};

const choose = (file: File) =>
  fireEvent.change(screen.getByLabelText(/Toca para elegir la imagen o el PDF/), { target: { files: [file] } });

const send = () => act(async () => fireEvent.click(screen.getByRole("button", { name: "Enviar comprobante" })));

describe("ReceiptUpload (Deportista · movil · pagos subir comprobante)", () => {
  it("shows the designed fields: dropzone with the limit, read-only amount, optional date and reference", () => {
    setup();
    expect(screen.getByText("JPG, PNG o PDF · máximo 5 MB")).toBeInTheDocument();
    const amount = screen.getByLabelText(/Monto a pagar/);
    expect(amount).toHaveValue("$180.000 COP");
    expect(amount).toHaveAttribute("readonly");
    expect(screen.getByText("Cargado por el club")).toBeInTheDocument();
    expect(screen.getByLabelText(/Fecha del pago/)).toHaveAttribute("max", "2031-01-06");
    expect(screen.getByLabelText(/Referencia de la transferencia/)).toHaveAttribute("maxlength", "100");
  });

  it("requires a file before sending", async () => {
    const { upload, submitAction } = setup();
    await send();
    expect(screen.getByText(RECEIPT_REQUIRED)).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
    expect(submitAction).not.toHaveBeenCalled();
  });

  it("rejects a file that is not JPG, PNG or PDF without uploading", async () => {
    const { upload, submitAction } = setup();
    choose(fileOf("foto.gif", "image/gif", 1000));
    expect(screen.getByText(RECEIPT_TYPE_ERROR)).toBeInTheDocument();
    await send();
    expect(upload).not.toHaveBeenCalled();
    expect(submitAction).not.toHaveBeenCalled();
  });

  it("rejects a PDF over the limit without uploading", async () => {
    const { upload, submitAction } = setup();
    choose(fileOf("grande.pdf", "application/pdf", 5 * MB + 1));
    expect(screen.getByText("El archivo pesa 5,0 MB; el máximo es 5,0 MB.")).toBeInTheDocument();
    await send();
    expect(upload).not.toHaveBeenCalled();
    expect(submitAction).not.toHaveBeenCalled();
  });

  it("shows the chosen file with its size and lets her remove it", () => {
    setup();
    choose(fileOf("comprobante-enero.pdf", "application/pdf", 1.2 * MB));
    expect(screen.getByText("comprobante-enero.pdf")).toBeInTheDocument();
    expect(screen.getByText("1,2 MB")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quitar comprobante-enero.pdf" }));
    expect(screen.queryByText("comprobante-enero.pdf")).not.toBeInTheDocument();
  });

  it("uploads a PDF as is to her folder and submits it with the trimmed details", async () => {
    const { upload, submitAction, compress, onSubmitted } = setup();
    choose(fileOf("c.pdf", "application/pdf", 1000));
    fireEvent.change(screen.getByLabelText(/Fecha del pago/), { target: { value: "2031-01-04" } });
    fireEvent.change(screen.getByLabelText(/Referencia de la transferencia/), { target: { value: "  REF-9  " } });
    await send();
    expect(compress).not.toHaveBeenCalled();
    const [path, , type] = upload.mock.calls[0];
    expect(path).toMatch(/^u1\/2031-01-[\w-]+\.pdf$/);
    expect(type).toBe("application/pdf");
    expect(submitAction).toHaveBeenCalledWith({ period: "2031-01-01", path, paidOn: "2031-01-04", reference: "REF-9" });
    expect(onSubmitted).toHaveBeenCalled();
  });

  it("compresses an image to WebP before uploading and sends empty details as null", async () => {
    const { upload, submitAction, compress } = setup();
    choose(fileOf("foto.jpg", "image/jpeg", 4 * MB));
    await send();
    expect(compress).toHaveBeenCalled();
    const [path, , type] = upload.mock.calls[0];
    expect(path).toMatch(/\.webp$/);
    expect(type).toBe("image/webp");
    expect(submitAction).toHaveBeenCalledWith({ period: "2031-01-01", path, paidOn: null, reference: null });
  });

  it("shows an error and keeps the form when the upload or the submission fails", async () => {
    const { onSubmitted } = setup({
      submitAction: vi.fn<ReceiptUploadProps["submitAction"]>().mockResolvedValue({ status: "error" }),
    });
    choose(fileOf("c.pdf", "application/pdf", 1000));
    await send();
    expect(screen.getByText(RECEIPT_SUBMIT_ERROR)).toBeInTheDocument();
    expect(screen.getByText("c.pdf")).toBeInTheDocument();
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it("does not submit when the upload fails", async () => {
    const submitAction = vi.fn<ReceiptUploadProps["submitAction"]>().mockResolvedValue({ status: "submitted" });
    setup({ upload: vi.fn().mockResolvedValue("error"), submitAction });
    choose(fileOf("c.pdf", "application/pdf", 1000));
    await send();
    expect(screen.getByText(RECEIPT_SUBMIT_ERROR)).toBeInTheDocument();
    expect(submitAction).not.toHaveBeenCalled();
  });

  it("accepts a large photo that fits once compressed (the limit applies to what is uploaded)", async () => {
    const { upload, compress } = setup();
    choose(fileOf("foto-celular.jpg", "image/jpeg", 9 * MB));
    expect(screen.getByText("foto-celular.jpg")).toBeInTheDocument();
    await send();
    expect(compress).toHaveBeenCalled();
    expect(upload).toHaveBeenCalled();
  });

  it("rejects a compressed image still over the limit without uploading", async () => {
    const { upload } = setup({
      compress: vi.fn(async () => {
        const blob = new Blob(["x"], { type: "image/webp" });
        Object.defineProperty(blob, "size", { value: 5 * MB + 1 });
        return blob;
      }),
    });
    choose(fileOf("foto.jpg", "image/jpeg", 9 * MB));
    await send();
    expect(screen.getByText("El archivo pesa 5,0 MB; el máximo es 5,0 MB.")).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
  });

  it("rejects a payment date after today without uploading", async () => {
    const { upload, submitAction } = setup();
    choose(fileOf("c.pdf", "application/pdf", 1000));
    fireEvent.change(screen.getByLabelText(/Fecha del pago/), { target: { value: "2031-01-07" } });
    await send();
    expect(screen.getByText(RECEIPT_FUTURE_DATE)).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
    expect(submitAction).not.toHaveBeenCalled();
  });

  it("explains an invalid receipt returned by the server", async () => {
    setup({ submitAction: vi.fn<ReceiptUploadProps["submitAction"]>().mockResolvedValue({ status: "invalid" }) });
    choose(fileOf("c.pdf", "application/pdf", 1000));
    await send();
    expect(screen.getByText(RECEIPT_INVALID)).toBeInTheDocument();
  });

  it("asks the server to discard the uploaded file when the submission never answers", async () => {
    const { upload, discardAction } = setup({
      submitAction: vi.fn<ReceiptUploadProps["submitAction"]>().mockRejectedValue(new TypeError("Failed to fetch")),
    });
    choose(fileOf("c.pdf", "application/pdf", 1000));
    await send();
    const [path] = upload.mock.calls[0];
    expect(discardAction).toHaveBeenCalledWith(path);
    expect(screen.getByText(RECEIPT_SUBMIT_ERROR)).toBeInTheDocument();
  });
});
