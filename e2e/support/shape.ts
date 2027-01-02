/*
 * The shape of a screen: its tabs, fields, days and cards from top to bottom, without what each
 * card holds. The skeleton of a screen has to have the one of the screen (log L106).
 *
 * shapeOf and placeSkeleton run in the browser, so they use nothing from outside.
 */

/** Two cards in a row count as one: how many there are depends on the data. */
export function shapeOf(selector: string): string[] {
  const kinds: Array<[string, (classes: DOMTokenList) => boolean]> = [
    ["days", (classes) => classes.contains("grid-cols-7")],
    ["tabs", (classes) => classes.contains("rounded-full") && classes.contains("p-1") && classes.contains("gap-1")],
    ["field", (classes) => classes.contains("h-13")],
    ["card", (classes) => classes.contains("border") && ["rounded-[1.75rem]", "rounded-3xl"].some((size) => classes.contains(size))],
  ];
  const found: string[] = [];
  const look = (element: Element) => {
    if (!element.checkVisibility() || element.id === "skeleton-to-compare") return;
    const kind = kinds.find(([, is]) => is(element.classList))?.[0];
    if (kind && found.at(-1) !== kind) found.push(kind);
    if (!kind) [...element.children].forEach(look);
  };
  for (const child of document.querySelector(selector)?.children ?? []) look(child);
  return found;
}

/**
 * The skeleton of the screen that is open: the server sends it first, and the data takes its place.
 * It is put in the page, out of sight, to look at it at the same width. Answers how to find it.
 */
export async function placeSkeleton(label: string): Promise<string | null> {
  const html = await (await fetch(location.href, { headers: { Accept: "text/html" } })).text();
  const sent = new DOMParser().parseFromString(html, "text/html");
  const skeleton = sent.querySelector(`main [role="status"][aria-label="${label}"]`);
  if (!skeleton) return null;
  const box = document.createElement("div");
  box.id = "skeleton-to-compare";
  box.style.cssText = "position:absolute;inset:0;opacity:0;pointer-events:none";
  box.append(skeleton);
  document.querySelector("main")?.append(box);
  return `#${box.id}`;
}

/**
 * What a screen has and its skeleton lacks, or the other way round; null when they agree. A card
 * only the skeleton has is right: with no data there is no list.
 */
export function difference(screen: readonly string[], skeleton: readonly string[], mayLack: readonly string[] = []): string | null {
  let next = 0;
  const extra: string[] = [];
  for (const kind of skeleton) {
    if (screen[next] === kind) next++;
    else if (kind !== "card" && !mayLack.includes(kind)) extra.push(kind);
  }
  if (next === screen.length && !extra.length) return null;
  return `the screen has "${screen.join(", ")}" and its skeleton "${skeleton.join(", ")}"`;
}
