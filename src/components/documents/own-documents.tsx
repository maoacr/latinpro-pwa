import { cn } from "cn";

import { deleteOwnDocumentAction, saveOwnDocumentAction } from "@/app/documentos/actions";
import { pageLead } from "@/components/onboarding/styles";
import { roleSession } from "@/lib/auth/role-session";
import { loadChecklist, loadDocumentLimit } from "@/lib/documents/data";
import { type Audience, progressOf, progressText } from "@/lib/documents/document";
import { OWN_DOCUMENTS_PATH, ownUploadPath } from "@/lib/documents/paths";
import { permissionPending } from "@/lib/image-use/answer";
import { loadImageStatus } from "@/lib/image-use/data";

import { DocumentChecklist } from "./checklist";
import { UploadScreen } from "./upload-screen";

/*
 * "Documentos" and "Subir documento" of the signed-in athlete or coach (ADR-0033, L88): the same
 * two screens, each with the list of its audience.
 */

const LEAD: Record<Audience, string> = {
  athlete: "Los ven la academia y tus entrenadores.",
  coach: "Solo los ven tú y la administración.",
};
/** Whether she gave it is not for her coaches (ADR-0040). */
export const PERMISSION_LEAD = "El permiso de fotos y videos lo ve solo la academia.";
export const EMPTY = {
  title: "Nada por entregar",
  text: "Cuando la academia te pida un documento, aparecerá aquí.",
};

export async function OwnDocuments({ audience }: { audience: Audience }) {
  const session = await roleSession(audience, { redirectAway: true });
  if (!session) return null;
  const [items, status] = await Promise.all([
    loadChecklist(session.supabase, audience, session.userId),
    audience === "athlete" ? loadImageStatus(session.supabase, session.userId) : null,
  ]);
  const progress = progressOf(items, permissionPending(status));
  return (
    <div className="flex flex-col gap-6">
      <p className={cn(pageLead, "mt-0")}>
        {progress.asked ? `${progressText(progress)} ` : ""}
        {LEAD[audience]}
        {status ? ` ${PERMISSION_LEAD}` : ""}
      </p>
      <DocumentChecklist
        items={items}
        permission={status && { status, audience: "athlete", athleteId: session.userId }}
        empty={EMPTY}
        uploadPath={ownUploadPath(audience)}
        deleteDocument={deleteOwnDocumentAction}
      />
    </div>
  );
}

export async function OwnUpload({ audience, params }: { audience: Audience; params: Promise<{ solicitud: string }> }) {
  const session = await roleSession(audience, { redirectAway: true });
  if (!session) return null;
  const { solicitud } = await params;
  const [items, maxBytes] = await Promise.all([
    loadChecklist(session.supabase, audience, session.userId),
    loadDocumentLimit(session.supabase),
  ]);
  return (
    <UploadScreen
      ownerId={session.userId}
      requestId={solicitud}
      items={items}
      maxBytes={maxBytes}
      action={saveOwnDocumentAction}
      backHref={OWN_DOCUMENTS_PATH[audience]}
    />
  );
}
