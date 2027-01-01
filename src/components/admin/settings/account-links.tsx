import { ActionRow } from "@/components/admin/athletes/athlete-profile";
import { ADMINS_SUBTITLE } from "@/components/admin/admins/admin-list";
import { sectionCard, sectionTitle } from "@/components/payments/styles";
import { ADMINS_PATH, LOCKED_ACCOUNTS_PATH } from "@/lib/admins/paths";

/** "Cuentas" of "Configuración": the two screens of the accounts (ADR-0036, L97; the artboard has no way in). */
export function AccountLinks() {
  return (
    <section className={sectionCard} aria-labelledby="configuracion-cuentas">
      <h2 id="configuracion-cuentas" className={sectionTitle}>
        Cuentas
      </h2>
      <ul className="m-0 list-none p-0">
        <ActionRow
          title="Cuentas de admin"
          meta={ADMINS_SUBTITLE}
          action={{ href: ADMINS_PATH, label: "Ver", hint: "cuentas de admin" }}
        />
        <ActionRow
          title="Cuentas bloqueadas"
          meta="Por intentos fallidos de ingreso."
          action={{ href: LOCKED_ACCOUNTS_PATH, label: "Ver", hint: "cuentas bloqueadas" }}
        />
      </ul>
    </section>
  );
}
