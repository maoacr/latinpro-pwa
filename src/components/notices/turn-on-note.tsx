"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useSyncExternalStore } from "react";

import { note } from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { shellFocus } from "@/components/app-shell/shell-styles";
import type { AppRole } from "@/lib/auth/roles";
import { NOTICES_PATH } from "@/lib/notices/paths";

import { usePushDevice } from "./use-push-device";
import { turnOnText } from "./words";

/*
 * Note of "Inicio" for who has not turned the notices on in this phone and still can. She can
 * put it away, and it does not come back on this phone.
 */

const HIDDEN_KEY = "latinpro-push-note-hidden";
const CHANGED = "latinpro-push-note";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

function isHidden(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) !== null;
  } catch {
    return false;
  }
}

function hide() {
  try {
    window.localStorage.setItem(HIDDEN_KEY, "1");
  } catch {
    // Without storage the note stays.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function TurnOnNote({ role }: { role: AppRole }) {
  const state = usePushDevice();
  const hidden = useSyncExternalStore(subscribe, isHidden, () => true);
  if (hidden || (state !== "off" && state !== "install")) return null;
  return (
    <div role="note" className={cn(note, "flex items-center gap-2 py-2 pr-2")}>
      <Link
        href={NOTICES_PATH[role]}
        className={cn("hit-44 flex-1 rounded-inner py-2 text-inherit underline underline-offset-4", shellFocus)}
      >
        {turnOnText(role)}
      </Link>
      <button
        type="button"
        aria-label="Ocultar este aviso"
        onClick={hide}
        className={cn(
          "hit-44 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-inherit",
          shellFocus,
        )}
      >
        <Icon name="close" className="size-4.5" />
      </button>
    </div>
  );
}
