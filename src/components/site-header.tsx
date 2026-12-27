import Link from "next/link";

import { Button } from "@/components/ui/button";
import { siteName } from "@/lib/site";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link
          href="/"
          className="rounded-md text-lg font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {siteName}
        </Link>
        <nav aria-label="Principal">
          <ul className="flex items-center gap-2">
            <li>
              <Button asChild>
                <Link href="/login">Ingresar</Link>
              </Button>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
