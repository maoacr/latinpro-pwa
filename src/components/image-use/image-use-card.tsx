import { cn } from "cn";

import { listDivider, rowMeta, rowName, sectionCard, warningNote } from "@/components/admin/athletes/styles";
import { linkButton } from "@/components/onboarding/styles";
import { badgeTones } from "@/components/payments/styles";
import {
  ANSWER_LABEL,
  GUARDIAN_CHANGED,
  type ImageAnswer,
  type ImageUse,
  askAgainReason,
  entryText,
  isOfFormerGuardian,
} from "@/lib/image-use/answer";
import { imageRecordPath } from "@/lib/image-use/paths";

import { IMAGE_TITLE, MISMATCH_TEXT, NO_HISTORY, RECORD_LINK, STATE_TEXT } from "./words";

/*
 * What counts today about publishing her photos and videos, and every answer before it, with the
 * record of each signature (ADR-0040).
 * The same card in her "Documentos" and in "Términos" of her profile. It has no artboard: it is the
 * card of "deportista ficha terminos", with its rows and badges.
 */

const TONE: Record<ImageAnswer, string> = {
  yes: badgeTones.info,
  no: badgeTones.danger,
  withdrawn: badgeTones.danger,
  none: badgeTones.award,
};

export function ImageAnswerBadge({ answer }: { answer: ImageAnswer }) {
  return <span className={TONE[answer]}>{ANSWER_LABEL[answer]}</span>;
}

export function ImageUseCard({ audience, use }: { audience: "admin" | "athlete"; use: ImageUse }) {
  // The other reasons speak to her.
  const reason = audience === "athlete" ? askAgainReason(use) : isOfFormerGuardian(use) ? GUARDIAN_CHANGED : null;
  return (
    <section className={cn(sectionCard, "flex flex-col gap-6")} aria-labelledby="permiso-fotos">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 id="permiso-fotos" className="m-0 text-lg leading-[1.3] font-bold">
            {IMAGE_TITLE}
          </h3>
          <ImageAnswerBadge answer={use.answer} />
        </div>
        <p className="m-0 text-[0.9375rem] leading-[1.5] font-medium">{STATE_TEXT[audience][use.answer]}</p>
        {reason ? <p className={rowMeta}>{reason}</p> : null}
      </div>
      {use.answeredBy === "academy" ? <p className={cn(warningNote, "m-0")}>{MISMATCH_TEXT[audience]}</p> : null}
      {use.history.length ? (
        <ul aria-label="Respuestas" className="m-0 list-none p-0">
          {use.history.map((entry) => (
            <li key={entry.id} className={cn("flex flex-col gap-1 py-4 first:pt-0 last:pb-0", listDivider)}>
              <p className={cn(rowName, "leading-[1.4] break-words")}>{entryText(entry)}</p>
              <div className="flex flex-wrap items-center justify-between gap-x-4">
                <p className={rowMeta}>{`Versión ${entry.version} del texto`}</p>
                {entry.authorized ? (
                  <a
                    href={imageRecordPath(entry.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${RECORD_LINK}: ${entryText(entry)}`}
                    className={cn(linkButton, "inline-flex min-h-11 items-center rounded-lg text-sm no-underline")}
                  >
                    {RECORD_LINK}
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={rowMeta}>{NO_HISTORY}</p>
      )}
    </section>
  );
}
