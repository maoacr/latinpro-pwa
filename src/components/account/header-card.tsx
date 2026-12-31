import { ProfilePhoto } from "@/components/photos/profile-photo";
import { rowMeta, sectionCard } from "@/components/payments/styles";
import type { RemovePhotoAction, SavePhotoAction } from "@/lib/photos/photo";

/*
 * First card of "Deportista | Entrenador | Admin · movil|tablet|escritorio · mi cuenta": her photo
 * or initials and her name, with the "Foto de perfil" actions that only the one of the admin draws
 * (ADR-0035 gives them to the three).
 */

export const PRIVACY_NOTE = "Es opcional. Solo la ven tú y la administración.";

export function HeaderCard({
  name,
  lines,
  initials,
  photoUrl,
  savePhotoAction,
  removePhotoAction,
}: {
  name: string;
  /** What she trains, or her place in the academy. */
  lines: readonly string[];
  initials: string;
  photoUrl: string | null;
  savePhotoAction: SavePhotoAction;
  removePhotoAction: RemovePhotoAction;
}) {
  return (
    <section className={sectionCard} aria-label="Foto de perfil">
      <ProfilePhoto
        initials={initials}
        photoUrl={photoUrl}
        saveAction={savePhotoAction}
        removeAction={removePhotoAction}
      >
        <h2 className="m-0 text-lg leading-[normal] font-bold">{name}</h2>
        {lines.map((line) => (
          <p key={line} className={rowMeta}>
            {line}
          </p>
        ))}
      </ProfilePhoto>
      <p className={rowMeta}>{PRIVACY_NOTE}</p>
    </section>
  );
}
