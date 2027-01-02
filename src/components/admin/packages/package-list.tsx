import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import {
  adminFocus,
  listDivider,
  pageSubtitle,
  pageTitle,
  primaryButton,
  rowMeta,
  rowName,
  sectionCard,
} from "@/components/admin/athletes/styles";
import type { PackageListItem } from "@/lib/catalog/packages";
import { NEW_PACKAGE_PATH, packageMeta, packagePath } from "@/lib/catalog/packages-schema";

/*
 * Admin package list ("Admin · movil|tablet|escritorio · paquetes" and "paquetes
 * vacio"): the card with one row per package and "Nuevo paquete". The page title comes
 * from the shell. Rendered on the server; "Editar" is a link, so the list needs no
 * client JavaScript.
 *
 * The personalized classes come below (`PersonalizedPriceList`), so each part has a heading.
 *
 * Inactive packages stay in the list, marked: they are out of the athlete's plan
 * picker (S6) but the admin still has to find them to reactivate or replace them.
 */

export const LIST_TITLE = "Paquetes mensuales";
export const LIST_SUBTITLE = "Paquetes que ven las deportistas al elegir plan.";
export const EMPTY_TITLE = "Aún no hay paquetes";
export const EMPTY_TEXT = "Crea el primer paquete para que las deportistas puedan elegir su plan.";
export const INACTIVE_TAG = "Inactivo";

function NewPackageLink() {
  return (
    <Link href={NEW_PACKAGE_PATH} className={cn(primaryButton, "w-full md:w-auto")}>
      Nuevo paquete
    </Link>
  );
}

export const catalogHeading = "m-0 text-lg leading-[1.3] font-bold";

/** One thing the academy sells: its name, its price and "Editar". */
export function CatalogRow({
  name,
  meta,
  active = true,
  href,
}: {
  name: string;
  meta: string;
  /** An inactive one stays in the list, marked. */
  active?: boolean;
  href: string;
}) {
  return (
    <li className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
      <div className="flex min-w-0 flex-col gap-1">
        <span className={cn(rowName, "block")}>
          {name}
          {active ? null : <span className={cn(rowMeta, "ml-2 inline")}>· {INACTIVE_TAG}</span>}
        </span>
        <span className={cn(rowMeta, "block")}>{meta}</span>
      </div>
      <Link
        href={href}
        aria-label={`Editar ${name}`}
        className={cn(
          "shrink-0 rounded-lg text-[0.9375rem] leading-[normal] font-semibold text-accent no-underline",
          adminFocus,
        )}
      >
        Editar
      </Link>
    </li>
  );
}

export function PackageList({ packages }: { packages: PackageListItem[] }) {
  if (packages.length === 0) {
    return (
      <section className={sectionCard} aria-labelledby="paquetes-vacio">
        <div className="flex flex-col items-center gap-4 p-6 text-center">
          <h2 id="paquetes-vacio" className={cn(pageTitle, "md:text-[1.75rem]")}>
            {EMPTY_TITLE}
          </h2>
          <p className={cn(pageSubtitle, "mt-0")}>{EMPTY_TEXT}</p>
          <NewPackageLink />
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6" aria-labelledby="paquetes-mensuales">
      <div>
        <h2 id="paquetes-mensuales" className={catalogHeading}>
          {LIST_TITLE}
        </h2>
        <p className={pageSubtitle}>{LIST_SUBTITLE}</p>
      </div>

      <div className={sectionCard}>
        <ul className="m-0 list-none p-0" aria-label="Lista de paquetes">
          {packages.map((pkg) => (
            <CatalogRow
              key={pkg.id}
              name={pkg.name}
              meta={packageMeta(pkg)}
              active={pkg.active}
              href={packagePath(pkg.id)}
            />
          ))}
        </ul>
      </div>

      <div className="flex">
        <NewPackageLink />
      </div>
    </section>
  );
}
