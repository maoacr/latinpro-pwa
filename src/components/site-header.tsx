import Image from "next/image";
import Link from "next/link";

import { SiteNav } from "@/components/site-nav";
import { siteName } from "@/lib/site";

/** Floating glass navbar (design "Landing v1"). */
export function SiteHeader() {
  return (
    <header className="relative z-20 mx-4 mt-4 md:mx-auto md:mt-6 md:w-[calc(100%-6rem)] md:max-w-[78rem] lg:w-[calc(100%-12rem)]">
      <div className="flex h-15 items-center justify-between rounded-full border border-foreground/15 bg-secondary/30 pr-2.5 pl-4.5 shadow-lg inset-shadow-2xs shadow-background/60 inset-shadow-foreground/15 backdrop-blur-xl backdrop-saturate-150 md:h-18 md:px-3.5">
        <Link
          href="/"
          className="rounded-md outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring"
        >
          <Image
            src="/brand/latinpro-icon.webp"
            alt={siteName}
            width={96}
            height={96}
            className="size-11 object-contain md:size-12"
          />
        </Link>
        <SiteNav />
      </div>
    </header>
  );
}
