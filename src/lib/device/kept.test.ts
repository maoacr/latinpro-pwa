// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { KEPT_ON_DEVICE } from "./kept";

/** Code that runs, without comments, by path. */
const SOURCES = new Map(
  [...readdirSync("src", { recursive: true, encoding: "utf8" }).map((file) => `src/${file}`), "public/sw.js"]
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /\.(ts|tsx|js)$/.test(file) && !/\.test\.tsx?$|\/testing\.tsx?$/.test(file) && file !== "src/lib/device/kept.ts")
    .map((file) => [file, readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")]),
);

const filesWith = (pattern: RegExp) => [...SOURCES].filter(([, code]) => pattern.test(code)).map(([file]) => file).sort();
const owners = (...places: string[]) =>
  [...new Set(KEPT_ON_DEVICE.filter(({ where }) => places.includes(where)).map(({ owner }) => owner))].sort();

describe("what the app keeps on a device", () => {
  it("is all in the list: nothing else opens a storage of the browser", () => {
    expect(filesWith(/\bcaches\.|\bindexedDB\.|\b(local|session)Storage\b|navigator\.storage|document\.cookie/)).toEqual(
      owners("cache", "database", "local", "session"),
    );
  });

  it("has the names of the code, each in its file", () => {
    const names = KEPT_ON_DEVICE.map(({ name }) => name);
    const found = [...SOURCES].flatMap(([file, code]) =>
      [...code.matchAll(/"(latinpro-[a-z0-9-]+)"/g)].filter(([, name]) => !EVENTS.has(name)).map(([, name]) => `${name} in ${file}`),
    );
    expect(new Set(found)).toEqual(new Set(KEPT_ON_DEVICE.map(({ name, owner }) => `${name} in ${owner}`)));
    expect(new Set(names).size).toBe(names.length);
  });

  it("the copies and their files go together", () => {
    const version = (kind: string) => KEPT_ON_DEVICE.find(({ name }) => name.startsWith(`latinpro-${kind}-`))?.name.split("-v")[1];
    expect(version("assets")).toBe(version("pages"));
  });
});

/** Names of events of the page, not of something kept. */
const EVENTS = new Set(["latinpro-push-note"]);

describe("data on the server", () => {
  /*
   * "100 % sincronizado y actualizado todo el tiempo" (Mao): no data is cached between requests. If
   * that changes, every kind of data has its tag and who clears it in src/lib/cache/tags.ts, the
   * only file that may use these.
   */
  it("is never cached outside the one file that would know how to clear it", () => {
    const cached = filesWith(/["']use cache|unstable_cache|\bcacheLife\(|\bcacheTag\(|\brevalidateTag\(|\bupdateTag\(|force-cache/);
    expect(cached.filter((file) => file !== "src/lib/cache/tags.ts")).toEqual([]);
  });
});
