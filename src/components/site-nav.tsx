"use client";

import { cn } from "cn";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

const sectionLinks = [
  { href: "/#programas", label: "Programas" },
  { href: "/#historia", label: "Historia" },
  { href: "/#familias", label: "Familias" },
] as const;

/**
 * Main navigation. On mobile the links collapse behind a "Menú" disclosure
 * button (design "Landing v1 · móvil"); from md up they are shown inline.
 */
export function SiteNav() {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <nav aria-label="Principal" className="flex items-center">
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="flex size-11 flex-col items-center justify-center gap-[5px] rounded-full border border-foreground/15 bg-foreground/5 text-foreground outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring md:hidden"
      >
        <span className="sr-only">Menú</span>
        <span
          aria-hidden="true"
          className={cn(
            "h-0.5 w-4.5 rounded-sm bg-foreground transition-transform motion-reduce:transition-none",
            open && "translate-y-[3.5px] rotate-45",
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "h-0.5 w-4.5 rounded-sm bg-foreground transition-transform motion-reduce:transition-none",
            open && "-translate-y-[3.5px] -rotate-45",
          )}
        />
      </button>

      <ul
        id={menuId}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) setOpen(false);
        }}
        className={cn(
          "absolute top-full right-0 mt-2 w-56 flex-col gap-1 rounded-xl border border-foreground/15 bg-background/95 p-2 backdrop-blur-xl",
          "md:static md:mt-0 md:flex md:w-auto md:flex-row md:items-center md:gap-8 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:pr-1.5 md:backdrop-blur-none",
          open ? "flex" : "hidden",
        )}
      >
        {sectionLinks.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="flex min-h-11 items-center rounded-md px-3 text-[0.9375rem] font-medium text-foreground/90 outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring md:min-h-0 md:px-0"
            >
              {link.label}
            </Link>
          </li>
        ))}
        <li>
          <Link
            href="/login"
            className="mt-1 flex h-11 items-center justify-center rounded-full border border-foreground/15 bg-foreground/5 px-5.5 text-[0.9375rem] font-semibold text-foreground outline-none hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring md:mt-0"
          >
            Ingresar
          </Link>
        </li>
      </ul>
    </nav>
  );
}
