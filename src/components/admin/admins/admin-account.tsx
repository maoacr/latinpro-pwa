import { cn } from "cn";

import { AccountLockNote } from "@/components/admin/accounts/account-lock";
import { ActionRow, DOCUMENT_ROW_TEXT, InfoRow } from "@/components/admin/athletes/athlete-profile";
import { note, pageTitle, rowMeta, sectionCard } from "@/components/admin/athletes/styles";
import { NO_PHONE } from "@/components/account/words";
import { CLUB_TAG, READ_ONLY_TAG } from "@/components/forms/words";
import { Avatar } from "@/components/photos/avatar";
import { documentText } from "@/lib/accounts/document";
import type { Admin } from "@/lib/admins/list";
import { adminDocumentPath, reactivateAdminPath, retireAdminPath } from "@/lib/admins/paths";
import { type AccountLock, type UnlockAction, lockText } from "@/lib/auth/account-lock";
import { phoneText } from "@/lib/coach-athletes/athletes";
import { fullName } from "@/lib/people/full-name";

import { createdText } from "./admin-list";

/*
 * The page of another admin (ADR-0036, L97; no artboard): the header and the rows of the profile
 * of an athlete, with the same actions as a coach but "Eliminar".
 */

export const RETIRE_ROW_TEXT = "Pierde el acceso de inmediato. Su historial de cambios se conserva.";
export const REACTIVATE_ROW_TEXT = "Recupera el acceso con el mismo usuario y contraseña.";
export const OWN_DATA_NOTE = "El nombre, el celular y la foto los cambia cada persona en “Mi cuenta”.";

export function AdminAccount({
  admin,
  lock,
  unlockAction,
}: {
  admin: Admin;
  /** Null when the account is out: there is nothing to open. */
  lock: AccountLock | null;
  unlockAction: UnlockAction;
}) {
  const { id, name } = admin;
  return (
    <div className="flex flex-col gap-6">
      <h2 className={pageTitle}>Perfil</h2>
      <section className={cn(sectionCard, "flex items-center gap-4")} aria-label="Persona">
        <Avatar initials={admin.initials} photoUrl={admin.photoUrl} size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="m-0 text-lg leading-[1.25] font-bold break-words">{fullName(admin.names)}</h3>
          <p className={rowMeta}>{`${admin.active ? "Activa" : "Dada de baja"} · ${createdText(admin.createdAt)}`}</p>
        </div>
      </section>
      <AccountLockNote name={name} lock={lock} action={unlockAction} />
      <section className={sectionCard} aria-label="Datos y acceso">
        <ul className="m-0 list-none p-0">
          <InfoRow label="Documento" tag={CLUB_TAG} value={documentText(admin)} />
          <InfoRow label="Usuario" tag="Generado automáticamente" value={admin.username} />
          <InfoRow label="Celular" tag={READ_ONLY_TAG} value={admin.phone ? phoneText(admin.phone) : NO_PHONE} />
          {lock ? <InfoRow label="Ingreso" tag="Intentos fallidos" value={lockText(lock)} /> : null}
          <ActionRow
            title="Corregir documento"
            meta={DOCUMENT_ROW_TEXT}
            action={{ href: adminDocumentPath(id), label: "Corregir", hint: `documento de ${name}` }}
          />
          {admin.active ? (
            <ActionRow
              title="Dar de baja la cuenta"
              meta={RETIRE_ROW_TEXT}
              action={{ href: retireAdminPath(id), label: "Dar de baja", hint: `a ${name}` }}
            />
          ) : (
            <>
              <InfoRow label="Motivo de la baja" tag="Dada de baja" value={admin.reason ?? ""} />
              <ActionRow
                title="Reactivar la cuenta"
                meta={REACTIVATE_ROW_TEXT}
                action={{ href: reactivateAdminPath(id), label: "Reactivar", hint: `a ${name}` }}
              />
            </>
          )}
        </ul>
      </section>
      <div role="note" className={note}>
        {OWN_DATA_NOTE}
      </div>
    </div>
  );
}
