import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { shellCyanText, shellFocus } from "@/components/app-shell/shell-styles";
import { rowMeta } from "@/components/payments/styles";
import { AUDIT_PATH } from "@/lib/audit/filters";

import { AUDIT_SUBTITLE } from "./audit-log";
import { SettingsCard } from "./settings-card";

/** "Auditoría" of "Configuración", with its way in like "Recordatorios" (the artboard has none). */
export function AuditLink() {
  return (
    <SettingsCard
      titleId="configuracion-auditoria"
      title="Auditoría"
      action={
        <Link
          href={AUDIT_PATH}
          className={cn("rounded-lg py-1 text-[0.9375rem] leading-5 font-semibold no-underline", shellCyanText, shellFocus)}
        >
          Ver los cambios
        </Link>
      }
    >
      <p className={cn(rowMeta, "mt-0")}>{AUDIT_SUBTITLE}</p>
    </SettingsCard>
  );
}
