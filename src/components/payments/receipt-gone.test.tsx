import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ReceiptGone } from "./receipt-gone";

afterEach(cleanup);

describe("ReceiptGone (ADR-0014)", () => {
  it("says that an expired receipt was deleted and the payment stays", () => {
    render(<ReceiptGone deleted />);
    expect(screen.getByText("Comprobante eliminado por antigüedad")).toBeTruthy();
    expect(screen.getByText("El pago sigue registrado.")).toBeTruthy();
  });

  it("does not call a failure a deletion", () => {
    render(<ReceiptGone deleted={false} />);
    expect(screen.getByText("No pudimos abrir el comprobante")).toBeTruthy();
    expect(screen.queryByText(/eliminado/)).toBeNull();
  });
});
