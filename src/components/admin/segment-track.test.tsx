import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SegmentTrack } from "./segment-track";

const ITEM = 100;
const NAMES = ["Datos", "Salud", "Pagos", "Documentos", "Términos"];

/** A bar of 200 px with items of 100 px, which jsdom does not lay out by itself. */
function layOut() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const track = this.closest('[role="list"]')!;
    const index = NAMES.indexOf(this.textContent ?? "");
    return this === track ? new DOMRect(0, 0, 200, 40) : new DOMRect(index * ITEM - track.scrollLeft, 0, ITEM, 40);
  });
}

function Bar({ open }: { open?: string }) {
  return (
    <SegmentTrack current={open} role="list">
      {NAMES.map((name) => (
        <a key={name} href={`#${name}`} aria-current={name === open ? "page" : undefined}>
          {name}
        </a>
      ))}
    </SegmentTrack>
  );
}

describe("SegmentTrack", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens with the current item in the middle of the bar", () => {
    layOut();
    render(<Bar open="Documentos" />);
    expect(screen.getByRole("list").scrollLeft).toBe(250);
  });

  it("moves when another item opens, and leaves alone what the person slides", () => {
    layOut();
    const { rerender } = render(<Bar open="Documentos" />);
    rerender(<Bar open="Pagos" />);
    expect(screen.getByRole("list").scrollLeft).toBe(150);
    screen.getByRole("list").scrollLeft = 20;
    rerender(<Bar open="Pagos" />);
    expect(screen.getByRole("list").scrollLeft).toBe(20);
  });

  it("stays where it is without a current item", () => {
    layOut();
    render(<Bar />);
    expect(screen.getByRole("list").scrollLeft).toBe(0);
  });
});
