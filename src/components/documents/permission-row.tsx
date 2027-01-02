import { cn } from "cn";
import { ChevronRightIcon } from "lucide-react";
import Link from "@/components/navigation/app-link";

import { ImageAnswerBadge } from "@/components/image-use/image-use-card";
import { MISMATCH_TEXT, PERMISSION_NAME, STATE_TEXT } from "@/components/image-use/words";
import { badgeTones } from "@/components/payments/styles";
import { athleteProfilePath } from "@/lib/athletes/filters";
import { type ImageStatus, isPendingAnswer } from "@/lib/image-use/answer";
import { ATHLETE_IMAGE_PATH } from "@/lib/image-use/paths";

import { documentActions, documentRow, documentText, openAction, rowMeta, rowName, uploadAction } from "./styles";

/*
 * The permission of photos and videos among the documents of an athlete (ADR-0040): it waits here
 * until it is signed or refused. It belongs to the app, so nobody deletes it from the list.
 */

export const SIGN = "Firmar";

export type PermissionItem = { status: ImageStatus; audience: "admin" | "athlete"; athleteId: string };

export function PermissionRow({ status, audience, athleteId }: PermissionItem) {
  const isPending = isPendingAnswer(status);
  const href = audience === "admin" ? athleteProfilePath(athleteId, "terminos") : ATHLETE_IMAGE_PATH;
  return (
    <li className={documentRow}>
      <div className={documentText}>
        <p className={cn(rowName, "break-words")}>{PERMISSION_NAME}</p>
        <p className={rowMeta}>
          {status.answeredBy === "academy" ? MISMATCH_TEXT[audience] : STATE_TEXT[audience][status.answer]}
        </p>
        <p className="m-0 mt-1 flex">
          {isPending ? <span className={badgeTones.award}>Pendiente</span> : <ImageAnswerBadge answer={status.answer} />}
        </p>
      </div>
      <div className={documentActions}>
        {isPending && audience === "athlete" ? (
          <Link href={href} aria-label={`${SIGN} ${PERMISSION_NAME}`} className={uploadAction}>
            {SIGN}
          </Link>
        ) : (
          <Link href={href} aria-label={`Abrir ${PERMISSION_NAME}`} className={openAction}>
            <ChevronRightIcon aria-hidden="true" className="size-4.5" />
          </Link>
        )}
      </div>
    </li>
  );
}
