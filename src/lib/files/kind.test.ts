import { describe, expect, it } from "vitest";

import { fileKind } from "./kind";

const bytes = (text: string) => Uint8Array.from(text, (character) => character.charCodeAt(0));

describe("fileKind", () => {
  it.each([
    ["pdf", "%PDF-1.7\n"],
    ["pdf", "\r\n\r\n%PDF-1.4"],
    ["jpeg", "\xff\xd8\xff\xe0"],
    ["png", "\x89PNG\r\n\x1a\n"],
    ["webp", "RIFF\x10\x00\x00\x00WEBPVP8 "],
  ])("recognizes a %s by its content", (kind, text) => {
    expect(fileKind(bytes(text))).toBe(kind);
  });

  it.each([
    ["nothing", ""],
    ["a page", "<!doctype html><script>alert(1)</script>"],
    ["a program", "MZ\x90\x00"],
    ["another RIFF", "RIFF\x10\x00\x00\x00WAVEfmt "],
    ["a PDF header too far in", `${" ".repeat(2000)}%PDF-1.7`],
  ])("refuses %s", (_name, text) => {
    expect(fileKind(bytes(text))).toBeNull();
  });
});
