"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";

import { Field, SelectControl, controlA11y } from "@/components/admin/athletes/form-parts";
import { sectionCard } from "@/components/admin/athletes/styles";
import { useReportPending } from "@/components/navigation/use-navigate";
import { type AthleteWithCredits, classCount } from "@/lib/personalized/classes";
import { ADMIN_PERSONALIZED, bookForHref } from "@/lib/personalized/paths";

/**
 * "Deportista" of "Admin · … · agendar": the ones with a class to book, and how many. Each
 * one has her own free hours, so choosing her opens the form with them.
 */
export function AthletePicker({ athletes, value }: { athletes: readonly AthleteWithCredits[]; value: string }) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  useReportPending(pending);
  return (
    <section className={cn(sectionCard, "@container")} aria-label="Para quién es" aria-busy={pending || undefined}>
      <Field id={id} label="Deportista" required>
        <SelectControl
          {...controlA11y(id, { required: true })}
          value={value}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.value;
            startTransition(() => router.replace(next ? bookForHref(next) : ADMIN_PERSONALIZED.book));
          }}
        >
          <option value="">Elige la deportista</option>
          {athletes.map((athlete) => (
            <option key={athlete.id} value={athlete.id}>
              {`${athlete.name} · ${classCount(athlete.available)} por agendar`}
            </option>
          ))}
        </SelectControl>
      </Field>
    </section>
  );
}
