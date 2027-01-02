import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { adminFocus, listDivider, pageSubtitle, primaryButton, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { shellCyanText } from "@/components/app-shell/shell-styles";
import { Avatar } from "@/components/photos/avatar";
import { ACCOUNT_PATH } from "@/lib/accounts/account-paths";
import type { AdminListItem } from "@/lib/admins/list";
import { NEW_ADMIN_PATH, adminPath } from "@/lib/admins/paths";
import { formatEffectiveDate } from "@/lib/athletes/level-history";
import { bogotaDate } from "@/lib/attendance/dates";

/*
 * "Admin · movil|tablet|escritorio · cuentas admin" (ADR-0036, L97), with the rows of
 * "Entrenadores": the photo, and apart, under the button, the ones who left with their reason.
 * "Dar de baja" is on the page of each admin, after "Ver", as with an athlete or a coach. Her own
 * row opens "Mi cuenta": nobody changes her own access.
 */

export const ADMINS_SUBTITLE = "Quién administra la academia.";
export const LEFT_TITLE = "Dadas de baja";

/** "Creada el 15 de marzo de 2027", by the day in Bogotá. */
export const createdText = (createdAt: string) => `Creada el ${formatEffectiveDate(bogotaDate(new Date(createdAt)))}`;

function AdminRows({ admins, ownId }: { admins: readonly AdminListItem[]; ownId: string }) {
  return (
    <ul className="m-0 list-none p-0">
      {admins.map((admin) => {
        const own = admin.id === ownId;
        return (
          <li key={admin.id} className={cn("flex items-center gap-3 py-row", listDivider)}>
            <Avatar initials={admin.initials} photoUrl={admin.photoUrl} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={cn(rowName, "break-words")}>{own ? `${admin.name} (tú)` : admin.name}</span>
              <span className={rowMeta}>
                {admin.active ? `Activa · ${createdText(admin.createdAt)}` : `Motivo: ${admin.reason}`}
              </span>
            </div>
            <Link
              href={own ? ACCOUNT_PATH.admin : adminPath(admin.id)}
              aria-label={own ? "Mi cuenta" : `Ver a ${admin.name}`}
              className={cn("hit-44 shrink-0 type-meta font-semibold no-underline", shellCyanText, adminFocus)}
            >
              {own ? "Mi cuenta" : "Ver"}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AdminList({ admins, ownId }: { admins: readonly AdminListItem[]; ownId: string }) {
  const left = admins.filter(({ active }) => !active);
  return (
    <div className="flex flex-col gap-section">
      <p className={cn(pageSubtitle, "mt-0")}>{ADMINS_SUBTITLE}</p>
      <section className={sectionCard} aria-label="Cuentas de admin">
        <AdminRows admins={admins.filter(({ active }) => active)} ownId={ownId} />
      </section>
      <div className="mt-3 flex">
        <Link href={NEW_ADMIN_PATH} className={cn(primaryButton, "w-full md:w-auto")}>
          Nueva cuenta de admin
        </Link>
      </div>
      {left.length ? (
        <section className={sectionCard} aria-labelledby="admins-de-baja">
          <h2 id="admins-de-baja" className="m-0 mb-2 type-title font-bold">
            {LEFT_TITLE}
          </h2>
          <AdminRows admins={left} ownId={ownId} />
        </section>
      ) : null}
    </div>
  );
}
