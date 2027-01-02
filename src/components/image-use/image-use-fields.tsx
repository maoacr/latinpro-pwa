import { OptionRows } from "@/components/forms/option-rows";
import { CheckboxField } from "@/components/onboarding/checkbox-field";
import type { FieldsProps } from "@/components/onboarding/data-fields";
import { note } from "@/components/onboarding/styles";
import { type AnsweredBy, type ImageAnswerValues, type ImageGuardian, guardianText } from "@/lib/image-use/answer";

import { type PadContainer, SignaturePad } from "./signature-pad";
import {
  NO_GUARDIAN_NOTE,
  NO_LABEL,
  OPINION_LABEL,
  OPTIONAL_NOTE,
  PERMISSION_NAME,
  SIGNATURE_NOTICE,
  SIGNATURE_STATEMENT,
  YES_LABEL,
  declarationLabel,
} from "./words";

/*
 * The question about her photos and videos (ADR-0040), the same in the first login and in
 * "Documentos": a yes and a no of the same size, none chosen before. The yes is signed, and for a
 * minor it also asks for the guardian's declaration and that she was heard. The options are the rows of "elegir plan".
 */

export type ImageUseFieldsProps = FieldsProps<ImageAnswerValues> & {
  answeredBy: Exclude<AnsweredBy, "academy">;
  guardian: ImageGuardian | null;
  /** Where the form is, so the space to sign fills the phone. */
  container: PadContainer;
};

export function ImageUseFields({ values, errors, idOf, onChange, answeredBy, guardian, container }: ImageUseFieldsProps) {
  const isMissingGuardian = answeredBy === "guardian" && !guardian;
  const options = [
    { value: "yes", label: YES_LABEL[answeredBy], disabled: isMissingGuardian },
    { value: "no", label: NO_LABEL, disabled: false },
  ] as const;
  return (
    <div className="flex flex-col gap-section">
      <OptionRows
        id={idOf("answer")}
        label={PERMISSION_NAME}
        options={options}
        value={values.answer}
        error={errors.answer}
        hint={OPTIONAL_NOTE[answeredBy]}
        onChange={(value) => {
          onChange("answer", value);
          // A no is not signed, so what was drawn does not travel with it.
          if (value === "no") onChange("signature", null);
        }}
      />
      {isMissingGuardian ? <p className={note}>{NO_GUARDIAN_NOTE}</p> : null}
      {guardian && answeredBy === "guardian" && values.answer === "yes" ? (
        <div className="flex flex-col gap-stack">
          <CheckboxField
            id={idOf("declarationAccepted")}
            label={declarationLabel(guardianText(guardian))}
            checked={values.declarationAccepted}
            error={errors.declarationAccepted}
            onChange={(checked) => onChange("declarationAccepted", checked)}
          />
          <CheckboxField
            id={idOf("opinionHeard")}
            label={OPINION_LABEL}
            checked={values.opinionHeard}
            error={errors.opinionHeard}
            onChange={(checked) => onChange("opinionHeard", checked)}
          />
        </div>
      ) : null}
      {values.answer === "yes" ? (
        <SignaturePad
          id={idOf("signature")}
          statement={SIGNATURE_STATEMENT[answeredBy]}
          notice={SIGNATURE_NOTICE}
          value={values.signature}
          error={errors.signature}
          onChange={(signature) => onChange("signature", signature)}
          container={container}
        />
      ) : null}
    </div>
  );
}
