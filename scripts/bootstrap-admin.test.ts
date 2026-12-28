// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  buildAdminProfile,
  environmentHost,
  maskDocNumber,
  parseBootstrapArgs,
} from "./bootstrap-admin-lib";

const valid = [
  "--first-name",
  "Ana",
  "--first-surname",
  "Prueba",
  "--doc-type",
  "CC",
  "--doc-number",
  "123456789",
];

describe("parseBootstrapArgs", () => {
  it("parses the required options", () => {
    expect(parseBootstrapArgs(valid)).toEqual({
      ok: true,
      value: {
        firstName: "Ana",
        firstSurname: "Prueba",
        secondSurname: undefined,
        docType: "CC",
        docNumber: "123456789",
        dryRun: false,
      },
    });
  });

  it("accepts --second-surname, --dry-run and the `--` pnpm forwards", () => {
    const result = parseBootstrapArgs([
      "--",
      "--dry-run",
      ...valid,
      "--second-surname",
      " De la Peña ",
    ]);
    expect(result).toMatchObject({
      ok: true,
      value: { secondSurname: "De la Peña", dryRun: true },
    });
  });

  it("trims names and accepts TI", () => {
    const result = parseBootstrapArgs([
      "--first-name",
      "  Ana ",
      "--first-surname",
      " Prueba",
      "--doc-type",
      "TI",
      "--doc-number",
      "1234567890",
    ]);
    expect(result).toMatchObject({
      ok: true,
      value: { firstName: "Ana", firstSurname: "Prueba", docType: "TI" },
    });
  });

  it("treats a blank --second-surname as absent", () => {
    const result = parseBootstrapArgs([...valid, "--second-surname", "  "]);
    expect(result).toMatchObject({ ok: true, value: { secondSurname: undefined } });
  });

  it("reports every missing required option in Spanish", () => {
    const result = parseBootstrapArgs([]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([
      "Falta --first-name (primer nombre).",
      "Falta --first-surname (primer apellido).",
      "Falta --doc-type (CC o TI).",
      "Falta --doc-number (número de documento).",
    ]);
  });

  it("rejects an invalid document type", () => {
    const args = [...valid];
    args[5] = "CE";
    expect(parseBootstrapArgs(args)).toEqual({
      ok: false,
      errors: ["--doc-type debe ser CC o TI."],
    });
  });

  it.each(["12345", "12.345.678", "abc123456", "1234567890123456"])(
    "rejects an invalid document number %j",
    (docNumber) => {
      const args = [...valid];
      args[7] = docNumber;
      expect(parseBootstrapArgs(args)).toEqual({
        ok: false,
        errors: ["--doc-number debe tener solo dígitos, entre 6 y 15."],
      });
    },
  );

  it("rejects names without letters", () => {
    const args = [...valid];
    args[1] = "123";
    expect(parseBootstrapArgs(args)).toEqual({
      ok: false,
      errors: ["--first-name debe contener al menos una letra."],
    });
  });

  it("rejects unknown options and positional arguments", () => {
    expect(parseBootstrapArgs([...valid, "--role", "coach"])).toEqual({
      ok: false,
      errors: ["Opción desconocida: --role."],
    });
    expect(parseBootstrapArgs([...valid, "extra"])).toEqual({
      ok: false,
      errors: ["Argumento inesperado: extra."],
    });
  });

  it("rejects an option without its value", () => {
    const result = parseBootstrapArgs(["--first-name"]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toBe("La opción --first-name necesita un valor.");
  });
});

describe("maskDocNumber", () => {
  it("masks all but the last 3 digits", () => {
    expect(maskDocNumber("123456789")).toBe("******789");
    expect(maskDocNumber("1234")).toBe("*234");
  });

  it("masks everything when there are 3 digits or fewer", () => {
    expect(maskDocNumber("123")).toBe("***");
    expect(maskDocNumber("")).toBe("");
  });
});

describe("environmentHost", () => {
  it("returns only the URL hostname", () => {
    expect(environmentHost("https://abcd.supabase.co/rest/v1?x=1")).toBe(
      "abcd.supabase.co",
    );
    expect(environmentHost("http://127.0.0.1:54321")).toBe("127.0.0.1");
  });
});

describe("buildAdminProfile", () => {
  it("builds the admin profiles row (adult, active)", () => {
    expect(
      buildAdminProfile("user-id", "anaprueba", {
        firstName: "Ana",
        firstSurname: "Prueba",
        secondSurname: undefined,
        docType: "CC",
        docNumber: "123456789",
        dryRun: false,
      }),
    ).toEqual({
      id: "user-id",
      role: "admin",
      username: "anaprueba",
      first_name: "Ana",
      first_surname: "Prueba",
      second_surname: null,
      doc_type: "CC",
      doc_number: "123456789",
      is_minor: false,
    });
  });
});
