import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { pageSubtitle, primaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { formatPriceCop } from "@/lib/catalog/packages-schema";
import {
  NEW_BUNDLE_PATH,
  type PersonalizedPrices,
  UNIT_PRICE_PATH,
  bundleMeta,
  bundleName,
  bundlePath,
} from "@/lib/catalog/personalized-prices";

import { CatalogRow, catalogHeading } from "./package-list";

/*
 * "Clases personalizadas" of "Paquetes" (ADR-0009, design brief 6.4, log L93): the price of one
 * class and the bundles, with what each one saves. No artboard: the rows and the button of the
 * monthly packages, which are on the same screen.
 */

export const PERSONALIZED_TITLE = "Clases personalizadas";
export const PERSONALIZED_SUBTITLE =
  "Se suman al paquete del mes. Con un paquete, la clase sale más barata; las demás cantidades valen el precio por clase.";

export function PersonalizedPriceList({ prices }: { prices: PersonalizedPrices }) {
  return (
    <section className="flex flex-col gap-section" aria-labelledby="precios-personalizadas">
      <div>
        <h2 id="precios-personalizadas" className={catalogHeading}>
          {PERSONALIZED_TITLE}
        </h2>
        <p className={pageSubtitle}>{PERSONALIZED_SUBTITLE}</p>
      </div>
      <div className={sectionCard}>
        <ul className="m-0 list-none p-0" aria-label="Precios de las clases personalizadas">
          <CatalogRow
            name="Precio por clase"
            meta={`${formatPriceCop(prices.unitPriceCop)} COP`}
            href={UNIT_PRICE_PATH}
          />
          {prices.bundles.map((bundle) => (
            <CatalogRow
              key={bundle.id}
              name={bundleName(bundle.quantity)}
              meta={bundleMeta(prices.unitPriceCop, bundle)}
              active={bundle.active}
              href={bundlePath(bundle.id)}
            />
          ))}
        </ul>
      </div>
      <div className="flex">
        <Link href={NEW_BUNDLE_PATH} className={cn(primaryButton, "w-full md:w-auto")}>
          Nuevo paquete de personalizadas
        </Link>
      </div>
    </section>
  );
}
