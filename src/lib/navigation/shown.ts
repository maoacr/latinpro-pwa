/*
 * "Ver más" of a long list: how many it shows lives in the address (`?ver=100`), so the list renders
 * on the server and the button is a link.
 */

export const PAGE_SIZE = 50;
/** The API of the database answers a thousand rows at most. */
const MAX_SHOWN = 950;

export function parseShown(value: string | undefined): number {
  const pages = Math.ceil(Number(value) / PAGE_SIZE);
  return pages >= 1 ? Math.min(pages * PAGE_SIZE, MAX_SHOWN) : PAGE_SIZE;
}
