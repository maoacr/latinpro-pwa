import Image from "next/image";

import { phoneDisplay, phoneE164, siteName, socialHandle } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-18 border-t border-foreground/8 px-6 pt-18 pb-14 text-center md:mt-0 md:px-24 md:pt-14 md:pb-20">
      <Image
        src="/brand/latinpro-logo.webp"
        alt={siteName}
        width={156}
        height={52}
        className="mx-auto h-11 w-auto object-contain md:h-13"
      />
      <p className="mt-3.5 text-sm text-muted-foreground md:mt-4.5 md:text-[0.9375rem]">
        Fusagasugá, Cundinamarca · Desde 2017
      </p>
      <div className="mt-5 text-[0.9375rem] leading-[1.8] font-medium text-foreground/85 md:mt-4 md:text-base md:leading-[1.9]">
        <p>
          WhatsApp y teléfono:{" "}
          <a
            href={`tel:${phoneE164}`}
            className="rounded-sm underline underline-offset-4 outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring"
          >
            {phoneDisplay}
          </a>
        </p>
        <p>Facebook, Instagram y TikTok: {socialHandle}</p>
      </div>
    </footer>
  );
}
