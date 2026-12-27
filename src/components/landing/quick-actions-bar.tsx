import Link from "next/link";

import { WhatsAppLink } from "@/components/landing/whatsapp-link";

/** Mobile-only sticky bottom bar: WhatsApp CTA always visible plus login. */
export function QuickActionsBar() {
  return (
    <aside
      aria-label="Acciones rápidas"
      className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 flex h-16 items-center gap-2 rounded-full border border-foreground/15 bg-background/70 p-2 shadow-xl inset-shadow-2xs shadow-background/70 inset-shadow-foreground/15 backdrop-blur-xl backdrop-saturate-150 md:hidden"
    >
      <WhatsAppLink className="h-12 flex-1 text-base shadow-none">
        Consultar por WhatsApp
      </WhatsAppLink>
      <Link
        href="/login"
        className="flex h-12 items-center rounded-full border border-foreground/15 bg-foreground/5 px-4.5 text-[0.9375rem] font-semibold text-foreground outline-none hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring"
      >
        Ingresar
      </Link>
    </aside>
  );
}
