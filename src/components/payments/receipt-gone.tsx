import { cn } from "cn";

import { rowMeta, rowTitle } from "./styles";

/**
 * In the place of a receipt that cannot be shown. Only one that expired says so (ADR-0014): a
 * failure to open it is not a deletion.
 */
export function ReceiptGone({ deleted, className }: { deleted: boolean; className?: string }) {
  return (
    <div className={cn("text-center", className)}>
      <p className={rowTitle}>{deleted ? "Comprobante eliminado por antigüedad" : "No pudimos abrir el comprobante"}</p>
      <p className={rowMeta}>{deleted ? "El pago sigue registrado." : "Intenta de nuevo en un momento."}</p>
    </div>
  );
}
