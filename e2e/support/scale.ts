/*
 * What the compact scale never gives up (docs ADR-0042, ADR-0026). scaleFindings runs in the browser,
 * so it uses nothing from outside.
 */

export type Finding = { what: "small to press" | "small text in a field" | "sticks out" | "covered"; who: string; size: string };

export function scaleFindings(): Finding[] {
  const LEAST = 43.5;
  /** The names inside the cards of the week, only from 1280 px: the minimum of WCAG 2.5.8. */
  const least = (element: Element) => (element.closest('section[aria-label="Semana"] li') ? 24 : LEAST);
  /** Seven days share the width of a narrow phone, so there they are 44 px only in height. */
  const isDayOfMonth = (element: Element) => innerWidth < 390 && element.closest('[role="grid"] td') !== null;
  const found: Finding[] = [];
  const name = (element: Element) =>
    (element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 40) || element.tagName.toLowerCase();
  const seen = (element: Element) => {
    const { width, height } = element.getBoundingClientRect();
    // The skip link is clipped until it has the focus.
    const clipped = getComputedStyle(element).clipPath !== "none";
    return element.checkVisibility({ visibilityProperty: true }) && !clipped && width > 2 && height > 2;
  };

  const out = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (out > 0) found.push({ what: "sticks out", who: "page", size: `${out}px` });

  const fields = [...document.querySelectorAll("input:not([type=checkbox], [type=radio], [type=hidden], [type=file]), select, textarea")];
  for (const field of innerWidth < 1280 ? fields.filter(seen) : []) {
    const size = parseFloat(getComputedStyle(field).fontSize);
    if (size < 16) found.push({ what: "small text in a field", who: name(field), size: `${size}px` });
  }

  /** What answers to a press: the box, its label, and the area that `hit-44` or Radix add with ::after or ::before. */
  const area = (element: Element) => {
    const box = (element.closest("label") ?? element).getBoundingClientRect();
    const own = [element, ...element.querySelectorAll("span")].flatMap((part) =>
      ["::after", "::before"].map((pseudo) => getComputedStyle(part, pseudo)).filter(({ content, position }) => content !== "none" && position === "absolute"),
    );
    return {
      width: Math.max(box.width, ...own.map(({ width }) => parseFloat(width) || 0)),
      height: Math.max(box.height, ...own.map(({ height }) => parseFloat(height) || 0)),
    };
  };
  /** A link inside a sentence follows its text (WCAG 2.5.8, "Inline"); the error summary is a list of them. */
  const inline = (element: Element) =>
    getComputedStyle(element).display === "inline" && getComputedStyle(element, "::after").position !== "absolute";

  for (const element of document.querySelectorAll("a[href], button, [role=switch], summary")) {
    if (!seen(element) || inline(element) || element.closest("nextjs-portal, [data-sonner-toaster]")) continue;
    const { width, height } = area(element);
    if (width < (isDayOfMonth(element) ? 24 : least(element)) || height < least(element)) {
      found.push({ what: "small to press", who: name(element), size: `${Math.round(width)}x${Math.round(height)}` });
    }
    if (element.closest("nav") || (element as HTMLButtonElement).disabled) continue;
    element.scrollIntoView({ block: "center", behavior: "instant" });
    const box = element.getBoundingClientRect();
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    // A new notice stays on top until she puts it away (ADR-0039).
    const other = top?.closest("[data-notice-message]") ? null : top?.closest("a, button");
    if (other && other !== element && !element.contains(other)) found.push({ what: "covered", who: name(element), size: name(other) });
  }
  window.scrollTo(0, 0);
  return found;
}
