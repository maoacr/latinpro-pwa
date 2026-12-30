import { toast } from "sonner";

import type { SaveOutcome } from "./sync-provider";

/**
 * Says how a save ended. What needs a decision (a conflict, a failure) is explained in the
 * cards on top of the screen, so it goes there instead of showing a toast.
 */
export function reportSave(outcome: SaveOutcome, texts: { saved: string; queued: string }) {
  if (outcome === "saved" || outcome === "queued") toast.success(texts[outcome]);
  else window.scrollTo(0, 0);
}
