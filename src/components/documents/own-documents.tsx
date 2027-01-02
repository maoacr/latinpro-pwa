import { cn } from "cn";

import { deleteOwnDocumentAction, saveOwnDocumentAction } from "@/app/documentos/actions";
import { pageLead } from "@/components/onboarding/styles";
import { roleData } from "@/lib/auth/role-session";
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
  const [items, status, athleteId] = await roleData(audience, ({ supabase, userId }) =>
    Promise.all([
      loadChecklist(supabase, audience, userId),
      audience === "athlete" ? loadImageStatus(supabase, userId) : null,
      userId,
    ]),
  );
  const progress = progressOf(items, permissionPending(status));
  return (
    <div className="flex flex-col gap-section">
      <p className={cn(pageLead, "mt-0")}>
        {progress.asked ? `${progressText(progress)} ` : ""}
        {LEAD[audience]}
        {status ? ` ${PERMISSION_LEAD}` : ""}
      </p>
      <DocumentChecklist
        items={items}
        permission={status && { status, audience: "athlete", athleteId }}
        empty={EMPTY}
        uploadPath={ownUploadPath(audience)}
        deleteDocument={deleteOwnDocumentAction}
      />
    </div>
  );
}

export async function OwnUpload({ audience, params }: { audience: Audience; params: Promise<{ solicitud: string }> }) {
  const { solicitud } = await params;
  const [items, maxBytes, ownerId] = await roleData(audience, ({ supabase, userId }) =>
    Promise.all([loadChecklist(supabase, audience, userId), loadDocumentLimit(supabase), userId]),
  );
  return (
    <UploadScreen
      ownerId={ownerId}
      requestId={solicitud}
      items={items}
      maxBytes={maxBytes}
      action={saveOwnDocumentAction}
      backHref={OWN_DOCUMENTS_PATH[audience]}
    />
  );
}
