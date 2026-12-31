import { redirect } from "next/navigation";
import { onTestFinished } from "vitest";

/**
 * Stand-in for a server action that ends in `redirect()`: in the browser Next.js rejects its
 * promise with the redirect and opens the next screen by itself.
 */
export async function redirectingAction(): Promise<never> {
  redirect("/siguiente");
}

/** Text of every alert added to the page from now on, also the ones that were gone at once. */
export function alertsSeen(): () => string[] {
  const seen: string[] = [];
  const read = (records: MutationRecord[]) => {
    for (const node of records.flatMap((record) => [...record.addedNodes])) {
      if (!(node instanceof Element)) continue;
      const alerts = [node, ...node.querySelectorAll("*")].filter((element) => element.matches('[role="alert"]'));
      seen.push(...alerts.map((alert) => alert.textContent ?? ""));
    }
  };
  const observer = new MutationObserver(read);
  observer.observe(document.body, { childList: true, subtree: true });
  onTestFinished(() => observer.disconnect());
  return () => {
    read(observer.takeRecords());
    return seen;
  };
}
