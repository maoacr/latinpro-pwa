import { cn } from "cn";

import { whatsappUrl } from "@/lib/site";

/** External WhatsApp call to action (opens in a new tab, announced to screen readers). */
export function WhatsAppLink({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground shadow-[0_12px_30px_-8px] inset-shadow-2xs shadow-primary/60 inset-shadow-foreground/30 outline-none hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring",
        className,
      )}
    >
      {children}
      <span className="sr-only"> (se abre en una pestaña nueva)</span>
    </a>
  );
}
