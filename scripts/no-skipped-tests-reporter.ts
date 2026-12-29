import type { FullConfig, FullResult, Reporter, Suite } from "@playwright/test/reporter";

/**
 * Playwright reporter for CI: a test that did not run fails the run (ADR-0025).
 *
 * The suites that need a local Supabase skip themselves without one, which is handy on
 * a laptop but would leave CI green without testing them.
 */
export default class NoSkippedTestsReporter implements Reporter {
  private suite?: Suite;

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  async onEnd(result: FullResult): Promise<{ status: FullResult["status"] } | undefined> {
    // A red run already says what is wrong, and its failures leave tests without running.
    if (result.status !== "passed") return undefined;

    const tests = this.suite?.allTests() ?? [];
    const skipped = tests.filter((test) => test.outcome() === "skipped");
    if (tests.length > 0 && skipped.length === 0) return undefined;

    const names = skipped.map((test) => `  - ${test.titlePath().filter(Boolean).join(" › ")}`);
    const summary = tests.length
      ? `${skipped.length} E2E ${skipped.length === 1 ? "test" : "tests"} did not run, so CI cannot be green:`
      : "No E2E test was found, so CI cannot be green.";
    console.error(["", summary, ...names].join("\n"));
    return { status: "failed" };
  }

  printsToStdio() {
    return false;
  }
}
