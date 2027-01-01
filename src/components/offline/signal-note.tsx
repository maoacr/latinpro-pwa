import { cn } from "cn";
import { WifiOffIcon } from "lucide-react";

import { awardText } from "@/components/home/styles";

/*
 * The banner of "Sistema · movil|tablet|escritorio · offline": award 35 % border, 16 px radius,
 * 600 14 px with the 18 px icon. Solid, because on a screen that is open it stays on top while
 * the content goes under it. Its words say when the data is from, which the artboard does not.
 */
export function SignalNote({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <p
      className={cn(
        "m-0 flex items-start gap-2.5 rounded-lg border border-award/35 px-4 py-3 text-sm leading-[1.4] font-semibold",
        "bg-[color-mix(in_srgb,var(--award)_22%,var(--background))]",
        awardText,
        className,
      )}
    >
      <WifiOffIcon aria-hidden="true" className="mt-px size-4.5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
