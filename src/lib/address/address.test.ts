import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  ADDRESS_MESSAGES,
  type AddressValues,
  EMPTY_ADDRESS,
  addressPreview,
  addressProblems,
  addressShape,
  parseSuffix,
  toAddress,
} from "./address";

const house: AddressValues = {
  ...EMPTY_ADDRESS,
  roadType: "calle",
  roadNumber: "8",
  crossNumber: "5",
  plate: "23",
  placeType: "house",
};
const parse = (values: AddressValues) => z.object(addressShape).parse(values);

describe("parseSuffix", () => {
  it.each([
    ["a", "A", ""],
    ["A bis", "A Bis", ""],
    ["bis", "Bis", ""],
    ["a bis b", "A Bis B", ""],
    ["sur", "", "Sur"],
    ["A ESTE", "A", "Este"],
    ["bis oeste", "Bis", "Oeste"],
    ["oeste", "", "Oeste"],
    ["abis", "A Bis", ""],
    ["", "", ""],
  ])("reads %j", (value, letter, quadrant) => {
    expect(parseSuffix(value)).toEqual({ letter, quadrant });
  });

  it.each(["7", "A-12", "norte sur", "casa", "#"])("rejects %j", (value) => {
    expect(parseSuffix(value)).toBeNull();
  });
});

describe("the address on one line", () => {
  it.each<[string, Partial<AddressValues>, string]>([
    ["the plain one", {}, "Calle 8 # 5 - 23"],
    ["letters", { roadType: "carrera", roadSuffix: "a", crossSuffix: "B" }, "Carrera 8A # 5B - 23"],
    ["bis on both roads", { roadSuffix: "bis", crossSuffix: "a bis" }, "Calle 8 Bis # 5A Bis - 23"],
    ["quadrants", { roadSuffix: "Sur", crossSuffix: "A Este" }, "Calle 8 Sur # 5A - 23 Este"],
    ["Bogotá's double kinds", { roadType: "avenida_calle", roadNumber: "26" }, "Avenida Calle 26 # 5 - 23"],
    ["a road with a name", { roadType: "avenida", roadNumber: "Las Palmas" }, "Avenida Las Palmas # 5 - 23"],
    ["a floor of a house", { floor: "2" }, "Calle 8 # 5 - 23, Piso 2"],
    [
      "a complex",
      { placeType: "complex", placeName: "Altos del Bosque", tower: "3", unit: "Apto 502", addressDetail: "Portería 2" },
      "Calle 8 # 5 - 23, Conjunto Altos del Bosque, Torre 3, Apto 502, Portería 2",
    ],
    [
      "a complex named with its word",
      { placeType: "complex", placeName: "Conjunto El Prado", unit: "Casa 12" },
      "Calle 8 # 5 - 23, Conjunto El Prado, Casa 12",
    ],
    ["a building without a name", { placeType: "building", floor: "3", unit: "301" }, "Calle 8 # 5 - 23, Piso 3, Apto 301"],
    ["no nomenclature", { roadType: "other", addressOther: "Vereda La Aguadita, finca 3" }, "Vereda La Aguadita, finca 3"],
  ])("writes %s", (_, change, line) => {
    expect(addressPreview({ ...house, ...change })).toBe(line);
  });

  it("shows nothing until the road is complete, and does not wait for the home", () => {
    expect(addressPreview(EMPTY_ADDRESS)).toBeNull();
    expect(addressPreview({ ...house, plate: "" })).toBeNull();
    expect(addressPreview({ ...house, placeType: "" })).toBe("Calle 8 # 5 - 23");
  });
});

describe("addressProblems", () => {
  const problems = (change: Partial<AddressValues>) => addressProblems(parse({ ...house, ...change }));

  it("asks for the number alone: its letter has its own field", () => {
    expect(problems({ roadNumber: "8A" })).toEqual({ roadNumber: ADDRESS_MESSAGES.numberOnly });
    expect(problems({ crossNumber: "5b" })).toEqual({ crossNumber: ADDRESS_MESSAGES.numberOnly });
    expect(problems({ plate: "x" })).toEqual({ plate: ADDRESS_MESSAGES.plateOnly });
  });

  it("asks for the name of a complex and for the home inside a complex or a building", () => {
    expect(problems({ placeType: "complex" })).toEqual({
      placeName: ADDRESS_MESSAGES.complexNameRequired,
      unit: ADDRESS_MESSAGES.unitRequired,
    });
    expect(problems({ placeType: "building" })).toEqual({ unit: ADDRESS_MESSAGES.unitRequired });
    expect(problems({ placeType: "house" })).toEqual({});
  });

  it("only asks for the text of an address without nomenclature", () => {
    expect(problems({ ...EMPTY_ADDRESS, roadType: "other" })).toEqual({ addressOther: ADDRESS_MESSAGES.otherRequired });
  });

  it("rejects a letter field that is not a letter, Bis or a quadrant", () => {
    const result = z.object(addressShape).safeParse({ ...house, roadSuffix: "12" });
    expect(result.error?.issues[0]).toMatchObject({ path: ["roadSuffix"], message: ADDRESS_MESSAGES.suffixInvalid });
  });
});

describe("toAddress", () => {
  it("normalizes the letters and drops what a hidden field kept", () => {
    const address = toAddress(
      parse({ ...house, roadSuffix: " a  BIS sur ", placeName: "Altos", tower: "3", addressOther: "Vereda" }),
    );
    expect(address).toMatchObject({ roadSuffix: "A Bis Sur", placeName: null, tower: null, addressOther: null });
    expect(toAddress(parse({ ...house, roadType: "other", addressOther: "Vereda" }))).toMatchObject({
      roadType: "other",
      addressOther: "Vereda",
      roadNumber: null,
      plate: null,
      placeType: null,
    });
  });
});
