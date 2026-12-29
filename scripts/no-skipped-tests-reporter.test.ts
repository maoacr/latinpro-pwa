// @vitest-environment node
import type { FullConfig, FullResult, Suite, TestCase } from "@playwright/test/reporter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import NoSkippedTestsReporter from "./no-skipped-tests-reporter";

type Outcome = ReturnType<TestCase["outcome"]>;

function run(outcomes: readonly Outcome[], status: FullResult["status"] = "passed") {
  const tests = outcomes.map((outcome, index) => ({
    outcome: () => outcome,
    titlePath: () => ["", "chromium", "auth.spec.ts", `test ${index}`],
  }));
  const reporter = new NoSkippedTestsReporter();
  reporter.onBegin({} as FullConfig, { allTests: () => tests } as unknown as Suite);
  return reporter.onEnd({ status } as FullResult);
}

describe("NoSkippedTestsReporter", () => {
  let printed: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    printed = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    printed.mockRestore();
  });

  it("leaves the result alone when every test ran", async () => {
    expect(await run(["expected", "flaky"])).toBeUndefined();
    expect(printed).not.toHaveBeenCalled();
  });

  it("fails a green run that skipped a test, and names it", async () => {
    expect(await run(["expected", "skipped"])).toEqual({ status: "failed" });
    const message = String(printed.mock.calls[0]?.[0]);
    expect(message).toContain("1 E2E test did not run");
    expect(message).toContain("chromium › auth.spec.ts › test 1");
    expect(message).not.toContain("test 0");
  });

  it("fails a run that found no tests", async () => {
    expect(await run([])).toEqual({ status: "failed" });
  });

  it("keeps the status of a run that already failed", async () => {
    expect(await run(["unexpected", "skipped"], "timedout")).toBeUndefined();
  });
});
