"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ActionRow, DOCUMENT_ROW_TEXT, InfoRow, rowItem } from "@/components/admin/athletes/athlete-profile";
import { adminFocus, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { ConfirmDelete } from "@/components/confirm-delete";
import { shellDangerText } from "@/components/app-shell/shell-styles";
import {
  type DeleteCoachAction,
  type DeleteCoachResult,
  type DeletionBlock,
  reactivateCoachPath,
  retireCoachPath,
} from "@/lib/coaches/leave";
import { type AccountLock, lockText } from "@/lib/auth/account-lock";
import type { Coach } from "@/lib/coaches/manage-coach";
import { COACHES_PATH, coachDocumentPath } from "@/lib/coaches/schema";

/*
 * "Acceso", under "Editar entrenador" (L80, L86, L97): whether failed attempts keep
 * her out, corregir documento, dar de baja or reactivar, and eliminar. The artboard of "entrenador dar de baja" has no button that opens it; these are the action
 * rows of the athlete's profile. What cannot be deleted says why, instead of a button.
 */

export const RETIRE_ROW_TEXT = "Pierde el acceso y sale de la lista. Su historial se conserva.";
export const REACTIVATE_ROW_TEXT = "Recupera el acceso con el mismo usuario y sus horas.";
export const DELETE_ROW_TEXT = "Borra la cuenta y sus datos. Para una creada por error o de prueba.";
export const BLOCK_TEXT: Record<DeletionBlock, string> = {
  history: "No se puede eliminar, porque ya tiene clases o asistencias en el historial.",
  groups: "No se puede eliminar mientras tenga grupos. Pásalos a otro entrenador o bórralos.",
};
export const DELETE_TEXT = "Se borran su cuenta, sus datos, sus documentos y sus horas. No se puede deshacer.";
export const DELETED = "Entrenador eliminado";

const DELETE_ERRORS: Record<Exclude<DeleteCoachResult["status"], "deleted">, string> = {
  ...BLOCK_TEXT,
  "not-found": "No encontramos este entrenador.",
  forbidden: "No tienes permiso para eliminar entrenadores.",
  error: "No pudimos eliminar el entrenador. Inténtalo de nuevo.",
};

export function CoachAccess({
  coach,
  lock,
  block,
  deleteAction,
}: {
  coach: Coach;
  /** What keeps her from signing in; null when her account is not active. */
  lock: AccountLock | null;
  /** Why the account cannot be deleted. */
  block: DeletionBlock | null;
  deleteAction: DeleteCoachAction;
}) {
  const router = useRouter();
  const name = `${coach.firstName} ${coach.firstSurname}`;

  async function run(): Promise<string | null> {
    const { status } = await deleteAction().catch((): DeleteCoachResult => ({ status: "error" }));
    if (status !== "deleted") return DELETE_ERRORS[status];
    toast.success(DELETED);
    router.push(COACHES_PATH);
    return null;
  }

  return (
    <section className={sectionCard} aria-label="Acceso">
      <ul className="m-0 list-none p-0">
        {lock ? <InfoRow label="Ingreso" tag="Intentos fallidos" value={lockText(lock)} /> : null}
        <ActionRow
          title="Corregir documento"
          meta={DOCUMENT_ROW_TEXT}
          action={{ href: coachDocumentPath(coach.id), label: "Corregir", hint: `documento de ${name}` }}
        />
        {coach.status === "active" ? (
          <ActionRow
            title="Dar de baja al entrenador"
            meta={RETIRE_ROW_TEXT}
            action={{ href: retireCoachPath(coach.id), label: "Dar de baja", hint: `a ${name}` }}
          />
        ) : (
          <>
            <InfoRow label="Motivo de la baja" tag="Dado de baja" value={coach.reason ?? ""} />
            <ActionRow
              title="Reactivar entrenador"
              meta={REACTIVATE_ROW_TEXT}
              action={{ href: reactivateCoachPath(coach.id), label: "Reactivar", hint: `a ${name}` }}
            />
          </>
        )}
        <li className={rowItem}>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className={rowName}>Eliminar entrenador</p>
            <p className={rowMeta}>{block ? BLOCK_TEXT[block] : DELETE_ROW_TEXT}</p>
          </div>
          {block ? null : (
            <ConfirmDelete
              trigger={
                <button
                  type="button"
                  aria-label={`Eliminar a ${name}`}
                  className={cn(
                    "hit-44 shrink-0 cursor-pointer border-0 bg-transparent p-0 type-body font-semibold",
                    shellDangerText,
                    adminFocus,
                  )}
                >
                  Eliminar
                </button>
              }
              title={`¿Eliminar a ${name}?`}
              text={DELETE_TEXT}
              confirm="Eliminar entrenador"
              run={run}
            />
          )}
        </li>
      </ul>
    </section>
  );
}
