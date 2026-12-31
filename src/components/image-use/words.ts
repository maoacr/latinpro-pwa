import type { AnsweredBy, ImageAnswer, ImageField } from "@/lib/image-use/answer";

/* Words of the permission of photos and videos (ADR-0040): the sentences are the ones of the legal draft. */

export const IMAGE_TITLE = "Fotos y videos";
/** Its name among the documents. */
export const PERMISSION_NAME = "Permiso para usar fotos y videos";

type Asked = Exclude<AnsweredBy, "academy">;

export const YES_LABEL: Record<Asked, string> = {
  guardian:
    "Autorizo a la academia a tomar y publicar fotos y videos de la deportista en sus redes sociales, su página web y su publicidad",
  athlete:
    "Autorizo a la academia a tomar y publicar fotos y videos míos en sus redes sociales, su página web y su publicidad",
};
export const NO_LABEL = "No autorizo";

export const OPTIONAL_NOTE: Record<Asked, string> = {
  guardian:
    "Es opcional. Si no autorizas, la deportista entrena y compite igual. Puedes retirar el permiso cuando quieras.",
  athlete: "Es opcional. Si no autorizas, entrenas y compites igual. Puedes retirar el permiso cuando quieras.",
};

export const declarationLabel = (guardian: string) => `Soy ${guardian}, representante legal de la deportista`;
export const OPINION_LABEL = "Le expliqué dónde se pueden ver sus fotos y videos, y escuché su opinión";
export const NO_GUARDIAN_NOTE =
  "Para autorizar, primero su acudiente debe aceptar los términos. Avísale a la academia.";

export const FIELD_LABEL: Record<ImageField, string> = {
  answer: "Respuesta",
  declarationAccepted: "Representante legal",
  opinionHeard: "Opinión de la deportista",
  signature: "Firma",
};

export const SIGNATURE_STATEMENT: Record<Asked, string> = {
  guardian: "Firmo este permiso como representante legal de la deportista. La firma es mía.",
  athlete: "Firmo este permiso en mi nombre. La firma es mía.",
};
/** It names everything that is kept: changing one means changing the other. */
export const SIGNATURE_NOTICE =
  "Puedes firmar después. Sin tu firma no publicamos fotos ni videos. La guardamos con este texto, tus datos, la fecha, la hora, la dirección IP y el dispositivo, solo como constancia de este permiso.";
export const PLACEHOLDER = "Firma aquí";
export const PAD_LABEL = {
  empty: "Espacio para firmar con el dedo, un lápiz o el mouse. Está vacío.",
  signed: "Tu firma",
};
/** For who does not see the space to sign. */
export const SIGNATURE_READY = "La firma está lista.";
export const CLEAR_LABEL = "Borrar";
export const OR_UPLOAD = "o si prefieres";
export const UPLOAD_LABEL = "Cargar firma";
export const UNREADABLE_FILE = "No pudimos leer la imagen. Elige otra.";

export const RECORD_LINK = "Ver constancia";

export const IMAGE_ERROR = "No pudimos guardar la respuesta. Recarga la página e inténtalo de nuevo.";

/** What each answer means for whoever reads it. */
export const STATE_TEXT: Record<"admin" | "athlete", Record<ImageAnswer, string>> = {
  admin: {
    yes: "Puedes publicar sus fotos y videos.",
    no: "No publiques sus fotos ni sus videos.",
    withdrawn: "Retiraron el permiso. No publiques nada nuevo y revisa lo que ya está publicado.",
    none: "Falta la firma o la respuesta. Mientras tanto, no publiques sus fotos ni sus videos.",
  },
  athlete: {
    yes: "La academia puede publicar tus fotos y videos.",
    no: "La academia no publica tus fotos ni tus videos.",
    withdrawn: "La academia ya no publica tus fotos ni tus videos.",
    none: "Falta firmar o responder. Mientras tanto, la academia no publica tus fotos ni tus videos.",
  },
};

/** Her birth date contradicts her mark of minor: nobody can say yes until the admin corrects it. */
export const MISMATCH_TEXT: Record<"admin" | "athlete", string> = {
  admin:
    "Su fecha de nacimiento no coincide con su registro de menor o mayor de edad. Corrígelo en \"Datos\" y la app vuelve a preguntar.",
  athlete:
    "Tu fecha de nacimiento no coincide con tu registro de menor o mayor de edad. Cuando la academia lo corrija, podrás responder.",
};

export const NO_HISTORY = "Todavía no hay respuestas.";
