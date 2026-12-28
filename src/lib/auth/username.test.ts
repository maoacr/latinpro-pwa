import { describe, expect, it, vi } from "vitest";
import {
  INTERNAL_EMAIL_DOMAIN,
  generateUsername,
  internalEmailFor,
  normalizeNamePart,
  normalizeUsername,
} from "./username";

/** `isTaken` that reports the given usernames as already in use. */
function takenSet(...taken: string[]) {
  const set = new Set(taken);
  return vi.fn((username: string) => set.has(username));
}

describe("normalizeNamePart", () => {
  it("lowercases, trims and removes accents, spaces, hyphens and apostrophes", () => {
    expect(normalizeNamePart("  María José ")).toBe("mariajose");
    expect(normalizeNamePart("De la Cruz")).toBe("delacruz");
    expect(normalizeNamePart("Peña")).toBe("pena");
    expect(normalizeNamePart("ÑÚÑEZ")).toBe("nunez");
    expect(normalizeNamePart("Gómez-Pérez")).toBe("gomezperez");
    expect(normalizeNamePart("D'Angelo")).toBe("dangelo");
    expect(normalizeNamePart("Müller")).toBe("muller");
  });

  it("removes any character outside a-z", () => {
    expect(normalizeNamePart("Ana2 (la) María.")).toBe("analamaria");
  });

  it("returns an empty string for blank input", () => {
    expect(normalizeNamePart("   ")).toBe("");
    expect(normalizeNamePart("")).toBe("");
  });
});

describe("generateUsername", () => {
  const maria = {
    firstName: "María",
    firstSurname: "De la Cruz",
    secondSurname: "Peña",
  };

  it("builds firstname + firstsurname + first letter of second surname (ADR-0006 example)", async () => {
    await expect(generateUsername(maria, () => false)).resolves.toBe(
      "mariadelacruzp",
    );
  });

  it("normalizes ñ and accents in every part", async () => {
    await expect(
      generateUsername(
        { firstName: "Íñigo", firstSurname: "Núñez", secondSurname: "Ávila" },
        () => false,
      ),
    ).resolves.toBe("inigonuneza");
  });

  it("uses firstname + firstsurname when there is no second surname", async () => {
    await expect(
      generateUsername({ firstName: "María", firstSurname: "Gómez" }, () => false),
    ).resolves.toBe("mariagomez");
  });

  it("treats a blank second surname as absent", async () => {
    await expect(
      generateUsername(
        { firstName: "María", firstSurname: "Gómez", secondSurname: "   " },
        () => false,
      ),
    ).resolves.toBe("mariagomez");
  });

  it("on collision appends more letters of the second surname, one by one", async () => {
    const names = { firstName: "María", firstSurname: "Gómez", secondSurname: "Pérez" };

    await expect(generateUsername(names, takenSet("mariagomezp"))).resolves.toBe(
      "mariagomezpe",
    );
    await expect(
      generateUsername(names, takenSet("mariagomezp", "mariagomezpe")),
    ).resolves.toBe("mariagomezper");
    await expect(
      generateUsername(
        names,
        takenSet("mariagomezp", "mariagomezpe", "mariagomezper"),
      ),
    ).resolves.toBe("mariagomezpere");
    await expect(
      generateUsername(
        names,
        takenSet("mariagomezp", "mariagomezpe", "mariagomezper", "mariagomezpere"),
      ),
    ).resolves.toBe("mariagomezperez");
  });

  it("checks candidates in order and stops at the first free one", async () => {
    const isTaken = takenSet("mariagomezp", "mariagomezpe");
    await generateUsername(
      { firstName: "María", firstSurname: "Gómez", secondSurname: "Pérez" },
      isTaken,
    );
    expect(isTaken.mock.calls.map(([u]) => u)).toEqual([
      "mariagomezp",
      "mariagomezpe",
      "mariagomezper",
    ]);
  });

  it("when the second surname is exhausted appends a numeric suffix from 2", async () => {
    const names = { firstName: "María", firstSurname: "Gómez", secondSurname: "Pérez" };
    const exhausted = [
      "mariagomezp",
      "mariagomezpe",
      "mariagomezper",
      "mariagomezpere",
      "mariagomezperez",
    ];

    await expect(generateUsername(names, takenSet(...exhausted))).resolves.toBe(
      "mariagomezperez2",
    );
    await expect(
      generateUsername(names, takenSet(...exhausted, "mariagomezperez2")),
    ).resolves.toBe("mariagomezperez3");
  });

  it("without second surname, a collision appends a numeric suffix from 2", async () => {
    const names = { firstName: "María", firstSurname: "Gómez" };

    await expect(generateUsername(names, takenSet("mariagomez"))).resolves.toBe(
      "mariagomez2",
    );
    await expect(
      generateUsername(names, takenSet("mariagomez", "mariagomez2")),
    ).resolves.toBe("mariagomez3");
  });

  it("supports an async isTaken", async () => {
    await expect(
      generateUsername(
        { firstName: "María", firstSurname: "Gómez" },
        async (u) => u === "mariagomez",
      ),
    ).resolves.toBe("mariagomez2");
  });

  it.each([
    [{ firstName: "", firstSurname: "Gómez" }, "El primer nombre"],
    [{ firstName: "   ", firstSurname: "Gómez" }, "El primer nombre"],
    [{ firstName: "María", firstSurname: "" }, "El primer apellido"],
    [{ firstName: "María", firstSurname: "  " }, "El primer apellido"],
    [{ firstName: "123", firstSurname: "Gómez" }, "El primer nombre"],
  ])("rejects empty or blank required parts %#", async (names, field) => {
    const isTaken = vi.fn(() => false);
    await expect(generateUsername(names, isTaken)).rejects.toThrow(field);
    expect(isTaken).not.toHaveBeenCalled();
  });

  it("every generated username matches the profiles.username check", async () => {
    const username = await generateUsername(maria, () => false);
    expect(username).toMatch(/^[a-z0-9]+$/);
  });
});

describe("internalEmailFor", () => {
  it("maps a username to the reserved internal email domain (ADR-0015)", () => {
    expect(INTERNAL_EMAIL_DOMAIN).toBe("usuarios.somoslatinpro.com");
    expect(internalEmailFor("mariadelacruzp")).toBe(
      "mariadelacruzp@usuarios.somoslatinpro.com",
    );
    expect(internalEmailFor("mariagomez2")).toBe(
      "mariagomez2@usuarios.somoslatinpro.com",
    );
  });

  it.each(["", "María", "maria gomez", "maria@x"])(
    "rejects a value that is not a valid username: %j",
    (username) => {
      expect(() => internalEmailFor(username)).toThrow("Usuario inválido");
    },
  );
});

describe("normalizeUsername (S4)", () => {
  it("trims and lowercases what the user typed", () => {
    expect(normalizeUsername("  MariaGomezP ")).toBe("mariagomezp");
  });

  it("keeps other characters so invalid usernames stay invalid", () => {
    expect(normalizeUsername("Maria.Gomez")).toBe("maria.gomez");
  });
});
