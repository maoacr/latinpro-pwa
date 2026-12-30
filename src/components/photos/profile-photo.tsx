"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  PHOTO_MESSAGES,
  type PhotoResult,
  type RemovePhotoAction,
  type SavePhotoAction,
  photoFormData,
} from "@/lib/photos/photo";

import { PhotoField } from "./photo-field";

/** Photo of an existing profile: each change is saved right away and refreshes the screen. */

export const PHOTO_SAVED = "Foto guardada";
export const PHOTO_REMOVED = "Foto quitada";

export function ProfilePhoto({
  initials,
  photoUrl,
  saveAction,
  removeAction,
  children,
}: {
  initials: string;
  photoUrl: string | null;
  saveAction: SavePhotoAction;
  removeAction: RemovePhotoAction;
  children: React.ReactNode;
}) {
  const router = useRouter();

  async function run(change: () => Promise<PhotoResult>, success: string, failure: string) {
    const { status } = await change().catch((): PhotoResult => ({ status: "error" }));
    if (status === "saved") {
      toast.success(success);
      router.refresh();
      return null;
    }
    return status === "error" ? failure : PHOTO_MESSAGES[status];
  }

  return (
    <PhotoField
      initials={initials}
      photoUrl={photoUrl}
      confirmLabel="Guardar foto"
      onPhoto={(photo) => run(() => saveAction(photoFormData(photo)), PHOTO_SAVED, PHOTO_MESSAGES.saveError)}
      onRemove={() => run(removeAction, PHOTO_REMOVED, PHOTO_MESSAGES.removeError)}
    >
      {children}
    </PhotoField>
  );
}
