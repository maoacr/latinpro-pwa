"use client";

import { ImageUseFields, type ImageUseFieldsProps } from "@/components/image-use/image-use-fields";
import { FIELD_LABEL } from "@/components/image-use/words";
import { FullText } from "@/components/onboarding/full-text";
import type { AccountResult } from "@/lib/accounts/account-schema";
import { OWN_DOCUMENTS_PATH } from "@/lib/documents/paths";
import { type ImageAnswerValues, type ImageDocument, emptyAnswer, parseImageAnswer } from "@/lib/image-use/answer";

import { AccountForm } from "./account-form";

/** "Documentos": gives, changes or withdraws the permission of photos and videos (ADR-0040). */
export function ImageUseAnswerForm({
  answeredBy,
  guardian,
  document,
  isAnswered,
  saveAction,
}: Pick<ImageUseFieldsProps, "answeredBy" | "guardian"> & {
  document: ImageDocument;
  isAnswered: boolean;
  saveAction: (values: ImageAnswerValues) => Promise<AccountResult>;
}) {
  return (
    <AccountForm
      title={isAnswered ? "Cambiar la respuesta" : "Responder"}
      initial={emptyAnswer(document.id)}
      parse={(values) => parseImageAnswer(values, answeredBy)}
      fieldLabels={FIELD_LABEL}
      saveAction={saveAction}
      backHref={OWN_DOCUMENTS_PATH.athlete}
    >
      {(form) => (
        <>
          <ImageUseFields {...form} answeredBy={answeredBy} guardian={guardian} container="card" />
          <FullText documents={[{ kind: "image_use", ...document }]} />
        </>
      )}
    </AccountForm>
  );
}
