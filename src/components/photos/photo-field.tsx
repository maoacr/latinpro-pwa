"use client";

import { cn } from "cn";
import { useEffect, useId, useRef, useState } from "react";

import { shellFocus } from "@/components/app-shell/shell-styles";
import { fieldError } from "@/components/onboarding/styles";
import { fileSizeError } from "@/lib/payments/files";
import {
  PHOTO_MESSAGES,
  PHOTO_SOURCE_MAX_BYTES,
  PHOTO_SOURCE_TYPES,
  photoTypeError,
} from "@/lib/photos/photo";

import { Avatar } from "./avatar";
import { CropDialog } from "./crop-dialog";
import { RemovePhoto } from "./remove-photo";

/*
 * Avatar with the actions of a profile photo: add or change it from the gallery or the
 * camera, crop it, and remove it (brief §3.2 and §4.5). What happens with the photo is up
 * to who uses it: the new coach form keeps it until the coach is created; "Editar
 * entrenador" and "Mi cuenta" save it right away (see ProfilePhoto).
 *
 * "Tomar foto" opens the camera and is shown only on touch devices; on a computer the
 * file picker is the same for both.
 */

export const ADD_LABEL = "Agregar foto";
export const CHANGE_LABEL = "Cambiar foto";
export const CAMERA_LABEL = "Tomar foto";

/** 40 px pill, smaller than the main buttons of the screen. */
const pill = cn(
  "inline-flex h-10 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 px-4 text-sm leading-[normal] font-semibold text-foreground",
  shellFocus,
);

export type PhotoFieldProps = {
  initials: string;
  photoUrl: string | null;
  /** Main button of the crop: "Usar foto" or "Guardar foto". */
  confirmLabel: string;
  /** Both answer the message to show when they fail, or null. */
  onPhoto: (photo: Blob) => Promise<string | null>;
  onRemove: () => Promise<string | null>;
  /** Text next to the avatar. */
  children: React.ReactNode;
};

export function PhotoField({ initials, photoUrl, confirmLabel, onPhoto, onRemove, children }: PhotoFieldProps) {
  const errorId = useId();
  const chooseButton = useRef<HTMLButtonElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => image?.close(), [image]);

  async function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const problem = photoTypeError(file.type) ?? fileSizeError(file.size, PHOTO_SOURCE_MAX_BYTES);
    setError(problem);
    if (problem) return;
    try {
      setImage(await createImageBitmap(file));
    } catch {
      setError(PHOTO_MESSAGES.unreadable);
    }
  }

  const input = {
    type: "file",
    accept: PHOTO_SOURCE_TYPES.join(","),
    onChange: choose,
    tabIndex: -1,
    "aria-hidden": true,
    className: "hidden",
  } as const;
  const describedBy = error ? errorId : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Avatar initials={initials} photoUrl={photoUrl} size="lg" />
        <div className="min-w-0 flex-1">{children}</div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          ref={chooseButton}
          type="button"
          className={pill}
          aria-describedby={describedBy}
          onClick={() => gallery.current?.click()}
        >
          {photoUrl ? CHANGE_LABEL : ADD_LABEL}
        </button>
        <button
          type="button"
          className={cn(pill, "hidden pointer-coarse:inline-flex")}
          aria-describedby={describedBy}
          onClick={() => camera.current?.click()}
        >
          {CAMERA_LABEL}
        </button>
        {photoUrl ? <RemovePhoto className={pill} onRemove={onRemove} focusAfter={chooseButton} /> : null}
      </div>
      <input ref={gallery} {...input} />
      <input ref={camera} {...input} capture="user" />

      {error ? (
        <p id={errorId} role="alert" className={fieldError}>
          {error}
        </p>
      ) : null}

      {image ? (
        <CropDialog image={image} confirmLabel={confirmLabel} onConfirm={onPhoto} onClose={() => setImage(null)} />
      ) : null}
    </div>
  );
}
