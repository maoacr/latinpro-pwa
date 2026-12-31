import type { DocType } from "@/lib/accounts/doc-types";
import { DOC_TYPE_NAME } from "@/lib/accounts/doc-types";
import { formatMoment } from "@/lib/athletes/acceptances";

import type { SignatureMethod } from "./answer";

/*
 * What the record of a signed permission says (ADR-0040): the text, who signed, when and from
 * where. It only tells what the app keeps, and never says what it is worth before the law.
 */

export type ImageRecord = {
  title: string;
  version: number;
  body: string;
  answeredAt: string;
  /** Null while nobody has withdrawn it. */
  withdrawnAt: string | null;
  ip: string | null;
  userAgent: string | null;
  method: SignatureMethod;
  signer: { name: string; docType: DocType; docNumber: string; relationship: string | null };
  athlete: { name: string; docType: DocType; docNumber: string };
  evidence: string;
  /** The code still matches everything that was signed. */
  intact: boolean;
};

const METHOD_TEXT: Record<SignatureMethod, string> = {
  drawn: "Dibujada en la pantalla",
  uploaded: "Cargada como imagen",
};

export const RECORD_TITLE = "Constancia del permiso para usar fotos y videos";
export const NO_IMAGE = "No pudimos mostrar la imagen de la firma.";
export const NOT_INTACT = "Los datos guardados no coinciden con el código de esta constancia.";

/** "Permiso retirado el 4 de enero de 2027, 9:10 a. m.", or that it was signed. */
export const recordStatus = ({ answeredAt, withdrawnAt }: ImageRecord) =>
  withdrawnAt
    ? `Firmado el ${formatMoment(answeredAt)}. Retirado el ${formatMoment(withdrawnAt)}.`
    : `Firmado el ${formatMoment(answeredAt)}.`;

const documentText = ({ docType, docNumber }: { docType: DocType; docNumber: string }) =>
  `${DOC_TYPE_NAME[docType]} ${docNumber}`;

/** Label and value of each line, in groups. */
export function recordFields({ signer, athlete, method, answeredAt, ip, userAgent, evidence }: ImageRecord) {
  return [
    {
      title: "Quién firma",
      lines: [
        ["Nombre", signer.name],
        ["Documento", documentText(signer)],
        ["Parentesco", signer.relationship ?? "Es la deportista"],
      ],
    },
    { title: "Deportista", lines: [["Nombre", athlete.name], ["Documento", documentText(athlete)]] },
    {
      title: "Cómo se firmó",
      lines: [
        ["Fecha y hora", `${formatMoment(answeredAt)} (hora de Colombia)`],
        ["Firma", METHOD_TEXT[method]],
        ["Dirección IP", ip ?? "No disponible"],
        ["Dispositivo", userAgent ?? "No disponible"],
        ["Código", evidence],
      ],
    },
  ] as const;
}
