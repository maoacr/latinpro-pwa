"use client";

import { cn } from "cn";
import { Dialog } from "radix-ui";
import { useEffect, useId, useRef, useState } from "react";

import { shellGlass, shellSoftText } from "@/components/app-shell/shell-styles";
import { fieldError, fieldLabel, primaryButton, secondaryButton } from "@/components/onboarding/styles";
import { encodeCanvas } from "@/lib/images/encode";
import { CENTERED, type Crop, MAX_ZOOM, PHOTO_SIZE, canMove, cropArea, dragCrop } from "@/lib/photos/crop";
import { PHOTO_MESSAGES } from "@/lib/photos/photo";

/*
 * Circular crop and preview of a profile photo (brief §3.2 and §4.5). There is no artboard
 * for it: it follows "Componentes · modales" (glass card with the title, the content, the
 * main button and "Cancelar"). The canvas is both the preview and what is saved.
 *
 * The photo moves by dragging it or with the sliders, so nobody needs to drag (WCAG 2.2,
 * 2.5.7) or to use a pointer.
 */

export const CROP_TITLE = "Ajusta la foto";
export const CROP_HELP = "Arrastra la foto o usa los controles.";
export const CROP_PREVIEW = "Vista previa de la foto";
export const RETRY_LABEL = "Reintentar";

const slider = "h-6 w-full cursor-pointer accent-accent disabled:cursor-default disabled:opacity-40";

const percent = (value: number) => `${Math.round(value * 100)} %`;

function Slider({
  label,
  value,
  min = 0,
  max = 1,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={fieldLabel}>
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={value}
        disabled={disabled}
        aria-valuetext={percent(value)}
        onChange={(event) => onChange(Number(event.target.value))}
        className={cn(
          slider,
          "rounded-full outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid",
        )}
      />
    </div>
  );
}

function draw(canvas: HTMLCanvasElement, image: ImageBitmap, crop: Crop) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { left, top, side } = cropArea(image, crop);
  // A transparent PNG gets a white background, never what is behind the photo.
  context.fillStyle = "white";
  context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, left, top, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
}

export type CropDialogProps = {
  image: ImageBitmap;
  confirmLabel: string;
  /** Saves the photo; answers the message to show when it fails, or null. */
  onConfirm: (photo: Blob) => Promise<string | null>;
  onClose: () => void;
};

export function CropDialog({ image, confirmLabel, onConfirm, onClose }: CropDialogProps) {
  // State instead of a ref: the dialog mounts its content after this component renders.
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [crop, setCrop] = useState(CENTERED);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (canvas) draw(canvas, image, crop);
  }, [canvas, image, crop]);

  const movable = canMove(image, crop);
  const update = (change: Partial<Crop>) => setCrop((current) => ({ ...current, ...change }));

  function handleMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drag.current || pending) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    drag.current = { x: event.clientX, y: event.clientY };
    const { width } = event.currentTarget.getBoundingClientRect();
    if (width) setCrop((current) => dragCrop(image, current, dx, dy, width));
  }

  async function confirm() {
    if (pending || !canvas) return;
    setPending(true);
    setError(null);
    let problem: string | null;
    try {
      problem = await onConfirm(await encodeCanvas(canvas));
    } catch {
      problem = PHOTO_MESSAGES.saveError;
    }
    setPending(false);
    if (problem) setError(problem);
    else onClose();
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && !pending && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <Dialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
            shellGlass,
          )}
        >
          <Dialog.Title className="m-0 text-xl leading-[1.25] font-bold">{CROP_TITLE}</Dialog.Title>
          <Dialog.Description className={cn("m-0 text-[0.9375rem] leading-[1.55]", shellSoftText)}>
            {CROP_HELP}
          </Dialog.Description>

          <canvas
            ref={setCanvas}
            width={PHOTO_SIZE}
            height={PHOTO_SIZE}
            role="img"
            aria-label={CROP_PREVIEW}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture?.(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY };
            }}
            onPointerMove={handleMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            className="mx-auto size-60 shrink-0 cursor-grab touch-none rounded-full border border-primary-foreground/18 active:cursor-grabbing"
          />

          <Slider
            label="Acercar"
            min={1}
            max={MAX_ZOOM}
            value={crop.zoom}
            disabled={pending}
            onChange={(zoom) => update({ zoom })}
          />
          <Slider
            label="Mover a los lados"
            value={crop.x}
            disabled={pending || !movable.x}
            onChange={(x) => update({ x })}
          />
          <Slider
            label="Mover arriba o abajo"
            value={crop.y}
            disabled={pending || !movable.y}
            onChange={(y) => update({ y })}
          />

          {error ? (
            <p role="alert" className={fieldError}>
              {error}
            </p>
          ) : null}

          <div className="mt-2 flex flex-col gap-3">
            <button
              type="button"
              className={primaryButton}
              disabled={pending}
              aria-busy={pending || undefined}
              onClick={confirm}
            >
              {error ? RETRY_LABEL : confirmLabel}
            </button>
            <Dialog.Close className={secondaryButton} disabled={pending}>
              Cancelar
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
