import { cn } from "cn";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { badgeTones } from "@/components/payments/styles";
import { type HealthData, hasHealthData, isReported } from "@/lib/coach-athletes/athletes";

import { cardTitle, reportedText } from "./styles";

/*
 * "Información de salud" with its "Sensible" chip ("Entrenador · … · deportista perfil"), the same
 * for her coach and for the admin: the only two who read it besides her (ADR-0022).
 */

export const NO_HEALTH_TEXT =
  "No registró datos de salud. Eso no quiere decir que no tenga alergias ni condiciones médicas.";
export const NOT_REGISTERED = "Sin registrar";

const HEALTH_ROWS = [
  { field: "allergies", label: "Alergias", empty: "Ninguna reportada" },
  { field: "conditions", label: "Condiciones médicas", empty: "Sin condiciones reportadas" },
  { field: "medications", label: "Medicación", empty: "Ninguna reportada" },
  { field: "bloodType", label: "Tipo de sangre", empty: NOT_REGISTERED },
  { field: "eps", label: "EPS", empty: NOT_REGISTERED },
] as const satisfies ReadonlyArray<{ field: keyof HealthData; label: string; empty: string }>;

export function HealthCard({ health }: { health: HealthData }) {
  return (
    <section className={sectionCard} aria-labelledby="informacion-de-salud">
      <div className="flex items-center justify-between gap-4">
        <h3 id="informacion-de-salud" className={cardTitle}>
          Información de salud
        </h3>
        <span className={badgeTones.award}>Sensible</span>
      </div>
      {hasHealthData(health) ? (
        <ul className="m-0 mt-2 list-none p-0">
          {HEALTH_ROWS.map(({ field, label, empty }) => {
            // Her own words always show, also "Ninguna": only silence gets ours.
            const answer = health[field]?.trim();
            return (
              <li key={field} className={cn("flex flex-col gap-1 py-4 last:pb-0", listDivider)}>
                <p className={rowName}>{label}</p>
                <p className={isReported(health[field]) ? reportedText : rowMeta}>{answer || empty}</p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={cn(rowMeta, "mt-4")}>{NO_HEALTH_TEXT}</p>
      )}
    </section>
  );
}
