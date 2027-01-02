import { cn } from "cn";
import Image from "next/image";

/*
 * "Componentes · avatar credencial · Avatar": a circle with the photo, or the initials on
 * primary 30 % when there is none (brief §8 "avatar with photo and initials"). The
 * initials stay behind the photo, so a link that expired or fails to load shows them
 * without any script.
 *
 * Decorative: the name is always written next to it. `unoptimized` keeps the private
 * photo out of the Next.js image cache (ADR-0014): the browser asks Storage directly.
 */

const SIZES = {
  /** Rows of a list. */
  md: "size-avatar type-body",
  /** Header of a profile and "Mi cuenta". */
  lg: "size-14 type-figure",
} as const;

export function Avatar({
  initials,
  photoUrl,
  size = "md",
}: {
  initials: string;
  photoUrl: string | null;
  size?: keyof typeof SIZES;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/30 font-bold text-foreground",
        SIZES[size],
      )}
    >
      {initials}
      {photoUrl ? (
        <Image
          src={photoUrl}
          alt=""
          fill
          unoptimized
          referrerPolicy="no-referrer"
          className="object-cover"
        />
      ) : null}
    </span>
  );
}
