import { describe, expect, it } from "vitest";

import {
  GUARDIAN_CHANGED,
  IMAGE_MESSAGES,
  type ImageUse,
  answerOf,
  askAgainReason,
  emptyAnswer,
  entryText,
  isOfFormerGuardian,
  isPendingAnswer,
  parseImageAnswer,
  permissionPending,
} from "./answer";

const DOCUMENT = "00000000-0000-4000-8000-000000000001";
const marta = { name: "Marta Gómez", relationship: "Madre" };
const signature = { method: "drawn", image: "data:image/webp;base64,AAAA" } as const;
const values = (change: object) => ({ ...emptyAnswer(DOCUMENT), ...change });

describe("answerOf (ADR-0040)", () => {
  it.each([
    [{ authorized: true, withdrawn: false }, "yes"],
    [{ authorized: false, withdrawn: false }, "no"],
    [{ authorized: false, withdrawn: true }, "withdrawn"],
    [{ authorized: null, withdrawn: false }, "none"],
  ])("%o is %s", (row, answer) => expect(answerOf(row)).toBe(answer));
});

describe("parseImageAnswer", () => {
  it("nothing is chosen before, so an answer is required", () => {
    expect(parseImageAnswer(emptyAnswer(DOCUMENT), "guardian")).toEqual({
      success: false,
      fieldErrors: { answer: IMAGE_MESSAGES.answerRequired },
    });
  });

  it("a guardian's yes needs the declaration, the opinion of the athlete and the signature", () => {
    expect(parseImageAnswer(values({ answer: "yes" }), "guardian")).toEqual({
      success: false,
      fieldErrors: {
        declarationAccepted: IMAGE_MESSAGES.declarationRequired,
        opinionHeard: IMAGE_MESSAGES.opinionRequired,
        signature: IMAGE_MESSAGES.signatureRequired,
      },
    });
    const complete = values({ answer: "yes", declarationAccepted: true, opinionHeard: true, signature });
    expect(parseImageAnswer(complete, "guardian")).toEqual({ success: true, data: complete });
  });

  it("a no never needs anything, and an adult's yes only her signature", () => {
    expect(parseImageAnswer(values({ answer: "no" }), "guardian").success).toBe(true);
    expect(parseImageAnswer(values({ answer: "yes", signature }), "athlete").success).toBe(true);
    expect(parseImageAnswer(values({ answer: "yes" }), "athlete")).toEqual({
      success: false,
      fieldErrors: { signature: IMAGE_MESSAGES.signatureRequired },
    });
  });

  it("what was drawn by mistake is not a signature", () => {
    expect(parseImageAnswer(values({ answer: "yes", signature: { method: "drawn", image: "" } }), "athlete")).toEqual({
      success: false,
      fieldErrors: { signature: IMAGE_MESSAGES.signatureShort },
    });
  });

  it("refuses anything that is not the form", () => {
    for (const wrong of [null, {}, values({ answer: "maybe" }), values({ answer: "yes", signature: "x" }), { ...values({ answer: "no" }), documentId: "x" }]) {
      expect(parseImageAnswer(wrong, "athlete").success).toBe(false);
    }
  });
});

describe("entryText", () => {
  // Intl puts narrow spaces around "a. m.".
  const text = (entry: Parameters<typeof entryText>[0]) => entryText(entry).replace(/\s/g, " ");
  const entry = { id: 1, version: 1, isForMinor: true, answeredAt: "2027-01-03T15:32:00Z" };
  it("says who signed and when; a no does not say who gave it", () => {
    expect(text({ ...entry, authorized: true, guardian: marta })).toBe(
      "Marta Gómez (Madre) firmó el permiso el 3 de enero de 2027 a las 10:32 a. m.",
    );
    expect(text({ ...entry, authorized: true, guardian: null })).toMatch(/^La deportista firmó el permiso el /);
    expect(text({ ...entry, authorized: false, guardian: null })).toMatch(/^Respondieron que no el /);
  });
});

describe("askAgainReason", () => {
  const document = { id: DOCUMENT, version: 2, title: "t", body: "b" };
  const last = { id: 1, version: 2, isForMinor: true, answeredAt: "2027-01-03T15:32:00Z", authorized: true, guardian: marta };
  const use: ImageUse = { answer: "none", document, history: [last], answeredBy: "athlete", guardian: marta };

  it("says why somebody who had answered is asked again", () => {
    expect(askAgainReason({ ...use, history: [{ ...last, version: 1, isForMinor: false }] })).toBe("El texto cambió desde la última respuesta.");
    expect(askAgainReason(use)).toMatch(/mayor de edad/);
    expect(askAgainReason({ ...use, history: [{ ...last, isForMinor: false }], answeredBy: "guardian" })).toMatch(/menor de edad/);
  });

  it("another main guardian answers again, though the text is the same (L102)", () => {
    const changed: ImageUse = { ...use, answeredBy: "guardian" };
    expect(askAgainReason(changed)).toBe(GUARDIAN_CHANGED);
    expect(isOfFormerGuardian(changed)).toBe(true);
    expect(isOfFormerGuardian({ ...changed, answer: "yes" })).toBe(false);
    expect(isOfFormerGuardian({ ...changed, history: [{ ...last, version: 1 }] })).toBe(false);
    expect(isOfFormerGuardian({ ...changed, history: [] })).toBe(false);
    expect(isOfFormerGuardian(use)).toBe(false);
  });

  it("nothing to say the first time, with an answer that counts, or while the academy has to correct her mark", () => {
    expect(askAgainReason({ ...use, history: [] })).toBeNull();
    expect(askAgainReason({ ...use, answer: "yes" })).toBeNull();
    expect(askAgainReason({ ...use, answeredBy: "academy" })).toBeNull();
  });
});

describe("what is pending in her documents", () => {
  it("nobody answered, and it is hers to answer", () => {
    expect(isPendingAnswer({ answer: "none", answeredBy: "guardian" })).toBe(true);
    expect(isPendingAnswer({ answer: "no", answeredBy: "guardian" })).toBe(false);
    expect(isPendingAnswer({ answer: "none", answeredBy: "academy" })).toBe(false);
  });

  it("it does not count without a published text, or while the academy has to act", () => {
    expect(permissionPending(null)).toBeNull();
    expect(permissionPending({ answer: "none", answeredBy: "academy" })).toBeNull();
    expect(permissionPending({ answer: "none", answeredBy: "athlete" })).toBe(true);
    expect(permissionPending({ answer: "withdrawn", answeredBy: "athlete" })).toBe(false);
  });
});
