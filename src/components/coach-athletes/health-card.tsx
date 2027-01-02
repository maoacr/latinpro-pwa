import { cn } from "cn";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { badgeTones } from "@/components/payments/styles";
import { type HealthData, hasHealthData, isReported } from "@/lib/health/health-data";
import { injuryDateText, timeSince } from "@/lib/health/injuries";

import { cardTitle, reportedText } from "./styles";

/*
 * "Información de salud" with its "Sensible" chip ("Entrenador · … · deportista perfil"), the same
 * for her coach and for the admin: the only two who read it besides her (ADR-0022). The artboard has
 * one row of conditions; each injury says how long ago it was (L104).
 */

export const NO_HEALTH_TEXT =
  "No registró datos de salud. Eso no quiere decir que no tenga alergias, lesiones ni condiciones médicas.";
export const NOT_REGISTERED = "Sin registrar";
/** Not "no tiene": nobody may have touched the question. */
export const NONE_REPORTED = "Ninguna reportada";
export const EARLIER_LABEL = "Condiciones o lesiones, sin clasificar";
export const EARLIER_HINT = "Lo escribió antes de que se preguntaran por separado.";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className={cn("flex flex-col gap-1 py-row last:pb-0", listDivider)}>
      <p className={rowName}>{label}</p>
      {children}
    </li>
  );
}

/** Her own words always show, also "Ninguna": only silence gets ours. */
function Answer({ answer, empty }: { answer: string | null; empty: string }) {
  return <p className={isReported(answer) ? reportedText : rowMeta}>{answer?.trim() || empty}</p>;
}

function Injuries({ injuries, today }: { injuries: HealthData["injuries"]; today: string }) {
  if (!injuries.length) return <p className={rowMeta}>{NONE_REPORTED}</p>;
  return (
    <ul className="m-0 mt-1 flex list-none flex-col gap-3 p-0">
      {injuries.map(({ name, date }, index) => (
        <li key={index} className="flex flex-col gap-1">
          <p className={reportedText}>{name}</p>
          <p className={rowMeta}>
            {injuryDateText(date)} · {timeSince(date, today)}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function HealthCard({
  health,
  today,
}: {
  health: HealthData;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
}) {
  const { earlierText } = health;
  return (
    <section className={sectionCard} aria-labelledby="informacion-de-salud">
      <div className="flex items-center justify-between gap-3">
        <h3 id="informacion-de-salud" className={cardTitle}>
          Información de salud
        </h3>
        <span className={badgeTones.award}>Sensible</span>
      </div>
      {hasHealthData(health) ? (
        <ul className="m-0 mt-2 list-none p-0">
          <Row label="Alergias">
            <Answer answer={health.allergies} empty={NONE_REPORTED} />
          </Row>
          <Row label="Lesiones">
            <Injuries injuries={health.injuries} today={today} />
          </Row>
          <Row label="Condiciones médicas">
            <Answer answer={health.medicalConditions} empty={NONE_REPORTED} />
          </Row>
          {earlierText?.trim() ? (
            <Row label={EARLIER_LABEL}>
              <Answer answer={earlierText} empty="" />
              <p className={rowMeta}>{EARLIER_HINT}</p>
            </Row>
          ) : null}
          <Row label="Medicación">
            <Answer answer={health.medications} empty={NONE_REPORTED} />
          </Row>
          <Row label="Tipo de sangre">
            <Answer answer={health.bloodType} empty={NOT_REGISTERED} />
          </Row>
          <Row label="EPS">
            <Answer answer={health.eps} empty={NOT_REGISTERED} />
          </Row>
        </ul>
      ) : (
        <p className={cn(rowMeta, "mt-3")}>{NO_HEALTH_TEXT}</p>
      )}
    </section>
  );
}
