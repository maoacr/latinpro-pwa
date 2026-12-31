import type { Page } from "@playwright/test";

/*
 * Alerts that show for a moment while the next screen loads: a normal assertion comes too
 * late for them. The page writes down every alert, and the list lasts until a full load.
 */

/** Before the first `goto`. Returns the text of every alert shown since the last full load. */
export async function watchAlerts(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { alertsSeen: string[] }).alertsSeen = seen;
    new MutationObserver((records) => {
      for (const node of records.flatMap((record) => [...record.addedNodes])) {
        if (!(node instanceof Element)) continue;
        for (const element of [node, ...node.querySelectorAll("*")]) {
          if (element.matches('[role="alert"]') && element.textContent) seen.push(element.textContent);
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  return () => page.evaluate(() => (window as unknown as { alertsSeen: string[] }).alertsSeen);
}
