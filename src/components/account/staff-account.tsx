import { removeOwnPhotoAction, saveOwnPhotoAction, saveStaffAction } from "@/app/mi-cuenta/actions";
import { DeviceCard } from "@/components/notices/device-card";
import { staffDataPath } from "@/lib/accounts/account-paths";
import type { StaffRole } from "@/lib/accounts/account-schema";
import { DOC_TYPE_NAME } from "@/lib/accounts/doc-types";
import { type Account, loadAccount } from "@/lib/accounts/my-account";
import { roleSession } from "@/lib/auth/role-session";
import { phoneText } from "@/lib/coach-athletes/athletes";
import { loadChecklist } from "@/lib/documents/data";
import { progressOf } from "@/lib/documents/document";
import type { ChecklistItem } from "@/lib/documents/document";
import { fullName } from "@/lib/people/full-name";

import { ClubRow, EditRow, RowsCard } from "./data-rows";
import { DocumentsLink } from "./documents-link";
import { HeaderCard } from "./header-card";
import { SignInCard } from "./sign-in-card";
import { StaffForm } from "./staff-form";
import { NO_PHONE } from "./words";

/*
 * "Entrenador | Admin · movil|tablet|escritorio · mi cuenta" with the overrides of ADR-0036: no
 * email. A coach has what the athlete has here (documents, photo, what she trains), but for the data
 * nobody uses of her (docs L90). The name of a coach is "Cargado por el club"; the one of an admin is hers to correct.
 */

const PLACE: Record<StaffRole, string> = { coach: "Equipo de entrenamiento", admin: "Administración" };

export function StaffAccountView({
  role,
  account,
  documents = null,
}: {
  role: StaffRole;
  account: Account;
  /** What the academy asks of a coach; an admin delivers none (ADR-0033). */
  documents?: readonly ChecklistItem[] | null;
}) {
  const { names, docType, docNumber, phone } = account;
  return (
    <>
      <HeaderCard
        name={`${names.firstName} ${names.firstSurname}`}
        lines={account.leads.length ? [PLACE[role], account.leads.join(" · ")] : [PLACE[role]]}
        initials={account.initials}
        photoUrl={account.photoUrl}
        savePhotoAction={saveOwnPhotoAction}
        removePhotoAction={removeOwnPhotoAction}
      />
      <RowsCard label="Tus datos">
        {role === "admin" ? (
          <EditRow title="Nombre" lines={[fullName(names)]} href={staffDataPath(role)} />
        ) : (
          <ClubRow label="Nombre" value={fullName(names)} />
        )}
        <ClubRow label="Documento" value={`${DOC_TYPE_NAME[docType]} · ${docNumber}`} />
        <EditRow title="Celular" lines={[phone ? phoneText(phone) : NO_PHONE]} href={staffDataPath(role)} />
      </RowsCard>
      {documents ? <DocumentsLink audience="coach" progress={progressOf(documents)} /> : null}
      <SignInCard username={account.username} />
    </>
  );
}

export async function StaffAccount({ role }: { role: StaffRole }) {
  const session = await roleSession(role, { redirectAway: true });
  if (!session) return null;
  const { supabase, userId } = session;
  const [account, documents] = await Promise.all([
    loadAccount(supabase, userId),
    role === "coach" ? loadChecklist(supabase, "coach", userId) : null,
  ]);
  return (
    <>
      <StaffAccountView role={role} account={account} documents={documents} />
      <DeviceCard role={role} userId={userId} />
    </>
  );
}

export async function StaffData({ role }: { role: StaffRole }) {
  const session = await roleSession(role, { redirectAway: true });
  if (!session) return null;
  const { names, docType, docNumber, phone } = await loadAccount(session.supabase, session.userId);
  return <StaffForm role={role} {...{ names, docType, docNumber, phone }} saveAction={saveStaffAction} />;
}
