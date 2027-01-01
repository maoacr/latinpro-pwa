import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: mocks.push }),
}));

import { FreshOnVisit } from "@/components/fresh-on-visit";
import type { PersonalizedPrices } from "@/lib/catalog/personalized-prices";

import { BundleForm, EDIT_BUNDLE_TITLE } from "./bundle-form";
import { PersonalizedPriceList } from "./personalized-price-list";
import { PRICE_SAVE_ERROR } from "./price-change";
import { UnitPriceForm } from "./unit-price-form";

const prices: PersonalizedPrices = {
  unitPriceCop: 45000,
  bundles: [
    { id: "b4", quantity: 4, priceCop: 160000, active: true },
    { id: "b6", quantity: 6, priceCop: 240000, active: false },
  ],
};
const effect = { quantity: 4, athletes: 2, fromCop: 160000, toCop: 180000 };

const field = (label: string) => screen.getByLabelText(label, { exact: true });
const change = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const save = async () => act(async () => fireEvent.click(screen.getByRole("button", { name: "Guardar" })));

beforeEach(() => mocks.push.mockClear());

describe("PersonalizedPriceList (ADR-0009, brief 6.4)", () => {
  it("lists the price of a class and every bundle with its saving", () => {
    render(<PersonalizedPriceList prices={prices} />);
    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Precio por clase$45.000 COPEditar",
      "4 clases personalizadas$160.000 COP · $40.000 cada clase · Ahorra $20.000Editar",
      "6 clases personalizadas· Inactivo$240.000 COP · $40.000 cada clase · Ahorra $30.000Editar",
    ]);
    expect(screen.getByRole("link", { name: "Editar Precio por clase" })).toHaveAttribute(
      "href",
      "/admin/paquetes/personalizadas/precio",
    );
    expect(screen.getByRole("link", { name: "Editar 4 clases personalizadas" })).toHaveAttribute(
      "href",
      "/admin/paquetes/personalizadas/b4",
    );
    expect(screen.getByRole("link", { name: "Nuevo paquete de personalizadas" })).toHaveAttribute(
      "href",
      "/admin/paquetes/personalizadas/nuevo",
    );
  });
});

describe("UnitPriceForm", () => {
  const setup = (action = vi.fn().mockResolvedValue({ status: "saved" })) => {
    render(<UnitPriceForm prices={prices} chargeDay="1 de febrero" action={action} />);
    return action;
  };

  it("says from when it counts, saves and goes back to the list", async () => {
    const action = setup();
    expect(screen.getByRole("note")).toHaveTextContent("Los cobros ya creados no cambian.");
    expect(screen.getByRole("note")).toHaveTextContent(
      "Los del próximo mes se crean el 1 de febrero. A la deportista que pague otro valor, la app le avisa.",
    );
    change("Precio por clase en COP", "50000");
    await save();
    expect(action).toHaveBeenCalledWith("50000", null);
    expect(mocks.push).toHaveBeenCalledWith("/admin/paquetes");
  });

  it("does not send a price that leaves a bundle without a saving", async () => {
    const action = setup();
    change("Precio por clase en COP", "40000");
    await save();
    expect(action).not.toHaveBeenCalled();
    expect(field("Precio por clase en COP")).toHaveAccessibleDescription(/el paquete de 4 clases no ahorra nada/);
  });
});

describe("BundleForm", () => {
  const setup = (action = vi.fn().mockResolvedValue({ status: "saved" }), bundle = prices.bundles[0] ?? null) => {
    render(<BundleForm bundle={bundle} prices={prices} chargeDay="1 de febrero" action={action} />);
    return action;
  };

  it("opens with the bundle and says what each class costs while the price is typed", () => {
    setup();
    expect(screen.getByRole("heading", { name: EDIT_BUNDLE_TITLE })).toBeInTheDocument();
    expect(field("Cantidad de clases")).toHaveValue("4");
    change("Precio en COP", "140000");
    expect(screen.getByText("$140.000 COP · $35.000 cada clase · Ahorra $40.000")).toBeInTheDocument();
  });

  it("shows who pays another price, and saves only after the admin confirms", async () => {
    const action = vi
      .fn()
      .mockResolvedValueOnce({ status: "confirm", effects: [effect] })
      .mockResolvedValueOnce({ status: "saved" });
    setup(action);
    fireEvent.click(screen.getByRole("switch", { name: "Activo" }));
    await save();

    const dialog = screen.getByRole("alertdialog", { name: "Cambia lo que pagan 2 deportistas" });
    expect(dialog).toHaveTextContent("Desde el cobro del 1 de febrero");
    expect(within(dialog).getByRole("listitem")).toHaveTextContent(
      "4 clases personalizadas · 2 deportistasDe $160.000 a $180.000 al mes",
    );
    expect(dialog).toHaveTextContent("La app les avisa 5 minutos después de guardar, y el celular no muestra valores.");
    expect(mocks.push).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambio" })));
    expect(action).toHaveBeenLastCalledWith({ quantity: "4", priceCop: "160000", active: false }, [effect]);
    expect(mocks.push).toHaveBeenCalledWith("/admin/paquetes");
  });

  it("changes nothing when the admin cancels", async () => {
    const action = setup(vi.fn().mockResolvedValue({ status: "confirm", effects: [effect] }));
    await save();
    await act(async () =>
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancelar" })),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("puts the error of the server on its field, and says when it could not save", async () => {
    const action = vi
      .fn()
      .mockResolvedValueOnce({ status: "invalid", errors: { quantity: "Ya existe un paquete." } })
      .mockRejectedValueOnce(new Error("offline"));
    setup(action);
    await save();
    expect(field("Cantidad de clases")).toHaveAccessibleDescription("Ya existe un paquete.");
    await save();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(PRICE_SAVE_ERROR));
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("starts empty again on the next visit", () => {
    const form = <BundleForm bundle={null} prices={prices} chargeDay="1 de febrero" action={vi.fn()} />;
    const { rerender } = render(<FreshOnVisit key="a">{form}</FreshOnVisit>);
    change("Cantidad de clases", "5");
    rerender(<FreshOnVisit key="b">{form}</FreshOnVisit>);
    expect(field("Cantidad de clases")).toHaveValue("");
  });
});
