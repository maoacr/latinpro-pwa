import Image from "next/image";

import { siteName } from "@/lib/site";

import { topBar, topBarLabel } from "./styles";

/** Glass top bar of the "Primer ingreso" artboards: logo icon + "Primer ingreso", or what this screen is. */
export function OnboardingHeader({ label = "Primer ingreso" }: { label?: string }) {
  return (
    <header className={topBar}>
      <Image
        src="/brand/latinpro-icon.webp"
        alt={siteName}
        width={192}
        height={192}
        className="block size-10"
      />
      <p className={topBarLabel}>{label}</p>
    </header>
  );
}
