import { ProfilePhoto } from "@/components/photos/profile-photo";
import { rowMeta, sectionCard } from "@/components/payments/styles";
import type { AthleteAccount } from "@/lib/accounts/my-account";
import type { RemovePhotoAction, SavePhotoAction } from "@/lib/photos/photo";

/*
 * "Deportista · movil|tablet|escritorio · mi cuenta": the header card with her photo or
 * initials, name and training, plus the "Foto de perfil" actions of the "Admin · … · mi
 * cuenta" artboard, which the athlete's draws only as initials (ADR-0035 gives her the
 * change). Her data comes in a later task; the
 * notifications switch of the artboard is components/notices/device-card.
 */

export const PRIVACY_NOTE = "Es opcional. Solo la ven tú y la administración.";

export function MyAccount({
  account,
  savePhotoAction,
  removePhotoAction,
}: {
  account: AthleteAccount;
  savePhotoAction: SavePhotoAction;
  removePhotoAction: RemovePhotoAction;
}) {
  return (
    <section className={sectionCard} aria-label="Foto de perfil">
      <ProfilePhoto
        initials={account.initials}
        photoUrl={account.photoUrl}
        saveAction={savePhotoAction}
        removeAction={removePhotoAction}
      >
        <h2 className="m-0 text-lg leading-[normal] font-bold">{account.name}</h2>
        {account.training.map((line) => (
          <p key={line} className={rowMeta}>
            {line}
          </p>
        ))}
      </ProfilePhoto>
      <p className={rowMeta}>{PRIVACY_NOTE}</p>
    </section>
  );
}
