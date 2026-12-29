import { describe, expect, it } from "vitest";

import { BREB_KEY_MESSAGES, deleteKeysTitle, parseBrebKeyForm } from "./breb-keys";

describe("Bre-B key form (ADR-0034 L42, L60)", () => {
  it("accepts a key with optional label and account holder, trimming blanks to null", () => {
    expect(parseBrebKeyForm({ label: "  Principal ", key: " @3232940600 ", accountHolder: "   " })).toEqual({
      ok: true,
      value: { label: "Principal", key: "@3232940600", accountHolder: null },
    });
  });

  it("requires the key", () => {
    expect(parseBrebKeyForm({ label: "", key: "  ", accountHolder: "" })).toEqual({
      ok: false,
      errors: { key: BREB_KEY_MESSAGES.keyRequired },
    });
    expect(BREB_KEY_MESSAGES.keyRequired).toBe("Escribe la llave Bre-B.");
  });

  it("limits the lengths of the key, label and account holder", () => {
    const result = parseBrebKeyForm({ label: "x".repeat(61), key: "k".repeat(81), accountHolder: "h".repeat(121) });
    expect(result).toEqual({
      ok: false,
      errors: {
        label: BREB_KEY_MESSAGES.labelTooLong,
        key: BREB_KEY_MESSAGES.keyTooLong,
        accountHolder: BREB_KEY_MESSAGES.accountHolderTooLong,
      },
    });
  });
});

describe("delete confirmation title", () => {
  it("counts the selected keys like the design", () => {
    expect(deleteKeysTitle(2)).toBe("¿Eliminar 2 llaves Bre-B?");
    expect(deleteKeysTitle(1)).toBe("¿Eliminar 1 llave Bre-B?");
  });
});
