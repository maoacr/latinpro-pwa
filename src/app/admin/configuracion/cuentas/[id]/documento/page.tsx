import type { Metadata } from "next";
import { Suspense } from "react";

import { DocumentForm } from "@/components/admin/accounts/document-form";
import { FormLoading } from "@/components/loading/screens";
import { adminPath } from "@/lib/admins/paths";

import { correctAdminDocumentAction } from "../../actions";
import { type AdminParams, loadAdmin } from "../load";

export const metadata: Metadata = {
  title: "Corregir documento",
  robots: { index: false },
};

async function CorrectDocument({ params }: { params: AdminParams }) {
  const { admin } = await loadAdmin(params);
  return (
    <DocumentForm
      role="admin"
      name={admin.name}
      username={admin.username}
      current={{ docType: admin.docType, docNumber: admin.docNumber }}
      back={{ href: adminPath(admin.id), label: "Volver a la cuenta" }}
      action={correctAdminDocumentAction.bind(null, admin.id)}
    />
  );
}

/** Type or number of the document of another admin (ADR-0007, L97). */
export default function CorrectDocumentPage({ params }: { params: AdminParams }) {
  return (
    <Suspense fallback={<FormLoading fields={2} />}>
      <CorrectDocument params={params} />
    </Suspense>
  );
}
