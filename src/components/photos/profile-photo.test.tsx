import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { PHOTO_FIELD, PHOTO_MESSAGES, type PhotoResult, type SavePhotoAction } from "@/lib/photos/photo";

import { ProfilePhoto } from "./profile-photo";
import { choosePhoto, decodeImage, drawImage, stubPhotoBrowserApis } from "./testing";

beforeEach(() => {
  refresh.mockReset();
  stubPhotoBrowserApis();
});
afterEach(() => vi.unstubAllGlobals());

function setup(photoUrl: string | null = null, result: PhotoResult = { status: "saved" }) {
  const saveAction = vi.fn<SavePhotoAction>(async () => result);
  const removeAction = vi.fn(async () => result);
  const view = render(
    <ProfilePhoto initials="LP" photoUrl={photoUrl} saveAction={saveAction} removeAction={removeAction}>
      Laura Pérez
    </ProfilePhoto>,
  );
  return { saveAction, removeAction, ...view };
}

const button = (name: string) => screen.getByRole("button", { name });
async function click(name: string) {
  await act(async () => {
    fireEvent.click(button(name));
  });
}

describe("ProfilePhoto", () => {
  it("shows the initials and offers to add a photo when there is none", () => {
    const { container } = setup();
    expect(screen.getByText("LP")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    expect(button("Agregar foto")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quitar foto" })).toBeNull();
  });

  it("shows the photo straight from storage, without the image optimizer", () => {
    const { container } = setup("https://storage.test/photo?token=t");
    expect(container.querySelector("img")).toHaveAttribute("src", "https://storage.test/photo?token=t");
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
    expect(button("Cambiar foto")).toBeInTheDocument();
  });

  it("offers the gallery and the camera, images only", () => {
    const { container } = setup();
    const [gallery, camera] = container.querySelectorAll('input[type="file"]');
    expect(gallery).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
    expect(gallery).not.toHaveAttribute("capture");
    expect(camera).toHaveAttribute("capture", "user");
  });

  it("crops, saves and refreshes", async () => {
    const { saveAction } = setup();
    await choosePhoto();
    expect(screen.getByRole("dialog", { name: "Ajusta la foto" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Vista previa de la foto" })).toBeInTheDocument();
    // The largest centered square of a 4000 x 3000 photo, as a 512 px square.
    expect(drawImage).toHaveBeenLastCalledWith(expect.anything(), 500, 0, 3000, 3000, 0, 0, 512, 512);

    await click("Guardar foto");
    expect(saveAction.mock.calls[0][0].get(PHOTO_FIELD)).toBeInstanceOf(Blob);
    expect(refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("moves and zooms with the sliders, without dragging (WCAG 2.5.7)", async () => {
    setup();
    await choosePhoto();
    const vertical = screen.getByRole("slider", { name: "Mover arriba o abajo" });
    expect(vertical).toBeDisabled();

    fireEvent.change(screen.getByRole("slider", { name: "Acercar" }), { target: { value: "2" } });
    expect(screen.getByRole("slider", { name: "Acercar" })).toHaveAttribute("aria-valuetext", "200 %");
    expect(vertical).toBeEnabled();
    fireEvent.change(vertical, { target: { value: "1" } });
    fireEvent.change(screen.getByRole("slider", { name: "Mover a los lados" }), { target: { value: "0" } });
    expect(drawImage).toHaveBeenLastCalledWith(expect.anything(), 0, 1500, 1500, 1500, 0, 0, 512, 512);
  });

  it("keeps the crop open with the reason and a retry when saving fails", async () => {
    const { saveAction } = setup(null, { status: "error" });
    await choosePhoto();
    await click("Guardar foto");
    expect(screen.getByRole("alert")).toHaveTextContent(PHOTO_MESSAGES.saveError);
    await click("Reintentar");
    expect(saveAction).toHaveBeenCalledTimes(2);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("closes without saving on Cancelar", async () => {
    const { saveAction } = setup();
    await choosePhoto();
    await click("Cancelar");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(saveAction).not.toHaveBeenCalled();
  });

  it.each([
    ["another format", new File(["x"], "a.pdf", { type: "application/pdf" }), PHOTO_MESSAGES.type],
    [
      "a file that is too large",
      Object.defineProperty(new File(["x"], "a.jpg", { type: "image/jpeg" }), "size", { value: 21 * 1024 * 1024 }),
      "El archivo pesa 21,0 MB; el máximo es 20,0 MB.",
    ],
  ])("explains %s next to the buttons", async (_name, file, message) => {
    setup();
    await choosePhoto(file);
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(button("Agregar foto")).toHaveAccessibleDescription(message);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("explains a damaged image", async () => {
    decodeImage.mockRejectedValue(new Error("decode"));
    setup();
    await choosePhoto();
    expect(screen.getByRole("alert")).toHaveTextContent(PHOTO_MESSAGES.unreadable);
  });

  it("removes only after the confirmation, and gives the focus back", async () => {
    const { removeAction } = setup("https://storage.test/photo");
    await click("Quitar foto");
    expect(removeAction).not.toHaveBeenCalled();
    const dialog = screen.getByRole("alertdialog", { name: "¿Quitar la foto?" });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Quitar foto" }));
    });
    expect(removeAction).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await act(async () => new Promise((resolve) => setTimeout(resolve)));
    expect(button("Cambiar foto")).toHaveFocus();
  });

  it("keeps the confirmation open when removing fails", async () => {
    setup("https://storage.test/photo", { status: "error" });
    await click("Quitar foto");
    await act(async () => {
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Quitar foto" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(PHOTO_MESSAGES.removeError);
  });
});
