import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

/*
 * jsdom implements no layout, so it ships no ResizeObserver. Radix measures its
 * components with one (the Switch thumb, for example), so without this stub every test
 * that renders one throws before asserting anything. Observing nothing is the honest
 * behaviour here: there are no sizes to report.
 */
if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

afterEach(() => {
  cleanup();
});
