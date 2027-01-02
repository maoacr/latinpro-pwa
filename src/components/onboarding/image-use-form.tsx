"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { ImageUseFields, type ImageUseFieldsProps } from "@/components/image-use/image-use-fields";
import { FIELD_LABEL, IMAGE_ERROR, IMAGE_TITLE } from "@/components/image-use/words";
import { useActionCall } from "@/lib/actions/use-action-call";
import {
  type ImageAnswerValues,
  type ImageDocument,
  type ImageField,
  emptyAnswer,
  parseImageAnswer,
} from "@/lib/image-use/answer";

import { errorItems } from "./data-fields";
import { ErrorSummary, ServerAlert } from "./fields";
import { FullText } from "./full-text";
import { linkButton, note, pageLead, pageTitle, primaryButton, sheet } from "./styles";

/*
 * Photos and videos in the first login (ADR-0040), right after the terms, while her guardian is still
 * there. It has no artboard: it is the sheet of "terminos menor", with the options of "elegir plan".
 * A signed yes, a no and leaving it for later all let her in; then it waits in "Documentos".
 */

export const LEAD: Record<ImageUseFieldsProps["answeredBy"], string> = {
  guardian: "Este permiso es aparte de los términos. Como la deportista es menor de edad, lo da su acudiente.",
  athlete: "Este permiso es aparte de los términos y lo decides tú.",
};
export const LATER = "Responder después";
export const SIGN_LATER = "Firmar después";

type Failure = { status: "invalid"; fieldErrors: Partial<Record<ImageField, string>> } | { status: "error" };

export type ImageUseFormProps = Pick<ImageUseFieldsProps, "answeredBy" | "guardian"> & {
  document: ImageDocument;
  /** Why it is asked again, when there was an answer. */
  reason: string | null;
  action: (values: ImageAnswerValues) => Promise<Failure>;
  laterAction: () => Promise<{ status: "error" }>;
};

export function ImageUseForm({ answeredBy, guardian, document, reason, action, laterAction }: ImageUseFormProps) {
  const [values, setValues] = useState(() => emptyAnswer(document.id));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submits, setSubmits] = useState(0);
  const [failed, setFailed] = useState(false);
  const { pending, run } = useActionCall();
  const summaryRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const idOf = (field: string) => `${baseId}-${field}`;

  useEffect(() => {
    if (submits) summaryRef.current?.focus();
  }, [submits]);
  useEffect(() => {
    if (failed) alertRef.current?.focus();
  }, [failed]);

  function showErrors(fieldErrors: Record<string, string | undefined>) {
    setErrors(fieldErrors);
    setSubmits((count) => count + 1);
  }

  async function send(call: () => Promise<Failure>) {
    if (pending) return;
    setErrors({});
    setFailed(false);
    const result = await run<Failure>(call, { status: "error" });
    if (!result) return;
    if (result.status === "invalid") showErrors(result.fieldErrors);
    else setFailed(true);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseImageAnswer(values, answeredBy);
    if (!parsed.success) return showErrors(parsed.fieldErrors);
    void send(() => action(values));
  }

  const summary = errorItems(errors, idOf, FIELD_LABEL);
  return (
    <section aria-labelledby={`${baseId}-title`} className={sheet}>
      <h1 id={`${baseId}-title`} className={pageTitle}>
        {IMAGE_TITLE}
      </h1>
      <p className={pageLead}>{LEAD[answeredBy]}</p>

      <form noValidate onSubmit={submit} aria-labelledby={`${baseId}-title`} className="mt-3 flex flex-col gap-section">
        {failed ? <ServerAlert ref={alertRef} message={IMAGE_ERROR} /> : null}
        {summary.length ? <ErrorSummary ref={summaryRef} id={`${baseId}-summary`} items={summary} /> : null}
        {reason ? <p className={note}>{reason}</p> : null}
        <ImageUseFields
          values={values}
          errors={errors}
          idOf={idOf}
          answeredBy={answeredBy}
          guardian={guardian}
          container="sheet"
          onChange={(field, value) => {
            setValues((current) => ({ ...current, [field]: value }));
            setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
          }}
        />
        <div className="mt-3 flex flex-col gap-stack">
          <button type="submit" disabled={pending} aria-busy={pending || undefined} className={cn(primaryButton, "w-full")}>
            {pending ? (
              <Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            ) : null}
            Guardar respuesta
          </button>
          <FullText documents={[{ kind: "image_use", ...document }]} />
          <button
            type="button"
            disabled={pending}
            onClick={() => void send(laterAction)}
            className={cn(linkButton, "min-h-11 self-center rounded-inner px-4")}
          >
            {values.answer === "yes" ? SIGN_LATER : LATER}
          </button>
        </div>
      </form>
    </section>
  );
}
