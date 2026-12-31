import { cn } from "cn";
import { PhoneIcon } from "lucide-react";

import { rowMeta, sectionCard } from "@/components/admin/athletes/styles";
import { type EmergencyContact, phoneText, telHref } from "@/lib/coach-athletes/athletes";

import { callAction, cardTitle } from "./styles";

/** Who to call in an accident: first in the profile of the athlete, for her coach and for the admin. */
export function EmergencyCard({
  emergency,
  emptyText,
}: {
  emergency: EmergencyContact | null;
  /** What to do while she has none. */
  emptyText: string;
}) {
  return (
    <section className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby="contacto-de-emergencia">
      <h3 id="contacto-de-emergencia" className={cardTitle}>
        Contacto de emergencia
      </h3>
      {emergency ? (
        <>
          <div className="flex flex-col gap-1">
            <p className="m-0 text-lg leading-[1.3] font-bold break-words">{emergency.name}</p>
            <p className={rowMeta}>{phoneText(emergency.phone)}</p>
          </div>
          <a href={telHref(emergency.phone)} aria-label="Llamar al contacto de emergencia" className={callAction}>
            <PhoneIcon aria-hidden="true" className="size-4.5" />
            Llamar
          </a>
        </>
      ) : (
        <p className={rowMeta}>{emptyText}</p>
      )}
    </section>
  );
}
