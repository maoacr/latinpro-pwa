"use client";

import { cn } from "cn";
import { useEffect, useRef, useState } from "react";

import { shellFocus } from "@/components/app-shell/shell-styles";
import { fieldError, fieldHint, fieldLabel } from "@/components/forms/styles";
import { linkButton } from "@/components/onboarding/styles";
import type { SignatureValue } from "@/lib/image-use/answer";
import { type InkPoint, type Stroke, drawStrokes, isSignature } from "@/lib/image-use/ink";
import { drawnSignature, uploadedSignature } from "@/lib/image-use/signature-image";
import { fileSizeError } from "@/lib/payments/files";
import { PHOTO_SOURCE_MAX_BYTES, PHOTO_SOURCE_TYPES, photoTypeError } from "@/lib/photos/photo";

import {
  CLEAR_LABEL,
  FIELD_LABEL,
  OR_UPLOAD,
  PAD_LABEL,
  PLACEHOLDER,
  SIGNATURE_READY,
  UNREADABLE_FILE,
  UPLOAD_LABEL,
} from "./words";

/*
 * Signature of whoever gives the permission (ADR-0040): drawn with the finger, a stylus or the
 * mouse on a white space, or an image of it. The image is the way in for who cannot draw (WCAG
 * 2.2, 2.5.7). The space is white in every theme because so is what is saved.
 */

/** From one side of a phone to the other, inside a container with this padding. */
const EDGE_TO_EDGE = {
  sheet: "max-[32rem]:-mx-5 max-[32rem]:rounded-none max-[32rem]:border-x-0",
  card: "max-[32rem]:-mx-6 max-[32rem]:rounded-none max-[32rem]:border-x-0",
} as const;
export type PadContainer = keyof typeof EDGE_TO_EDGE;

/** Fits the canvas to the pixels of the screen and draws the strokes again, so they stay sharp. */
function redraw(canvas: HTMLCanvasElement | null, strokes: readonly Stroke[]) {
  const context = canvas?.getContext("2d");
  if (!canvas || !context || !canvas.clientWidth) return;
  const density = window.devicePixelRatio || 1;
  const width = Math.round(canvas.clientWidth * density);
  const height = Math.round(canvas.clientHeight * density);
  // Changing the size also clears it.
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  else context.clearRect(0, 0, width, height);
  drawStrokes(context, canvas.width, strokes);
}

function pointsOf(event: React.PointerEvent<HTMLCanvasElement>): InkPoint[] {
  const { left, top, width } = event.currentTarget.getBoundingClientRect();
  // A fast hand moves more often than the screen is painted: these are the points in between.
  const moves = event.nativeEvent.getCoalescedEvents?.() ?? [];
  return (moves.length ? moves : [event]).map(({ clientX, clientY }) => ({
    x: (clientX - left) / width,
    y: (clientY - top) / width,
  }));
}

export type SignaturePadProps = {
  id: string;
  /** What the signature says. */
  statement: string;
  /** What is kept with it. */
  notice: string;
  value: SignatureValue | null;
  error?: string;
  onChange: (value: SignatureValue | null) => void;
  container: PadContainer;
};

export function SignaturePad({ id, statement, notice, value, error, onChange, container }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const pointer = useRef<number | null>(null);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const update = () => redraw(canvas, strokes.current);
    // The window also tells when it moves to a screen with another density.
    const observer = new ResizeObserver(update);
    observer.observe(canvas);
    window.addEventListener("resize", update);
    // Without this, the browser takes the end of a quick stroke for the start of a scroll and loses
    // the next tap, which is the one on the button that saves.
    const keep = (event: TouchEvent) => event.preventDefault();
    canvas.addEventListener("touchstart", keep, { passive: false });
    return () => {
      canvas.removeEventListener("touchstart", keep);
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== null || !event.isPrimary || event.button !== 0) return;
    pointer.current = event.pointerId;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    strokes.current.push(pointsOf(event).slice(-1));
    setHasStrokes(true);
    setProblem(null);
    redraw(event.currentTarget, strokes.current);
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.pointerId !== pointer.current) return;
    strokes.current.at(-1)?.push(...pointsOf(event));
    redraw(event.currentTarget, strokes.current);
  }

  function end(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    onChange({ method: "drawn", image: isSignature(strokes.current) ? drawnSignature(strokes.current) : "" });
  }

  function erase() {
    strokes.current = [];
    setHasStrokes(false);
    redraw(canvasRef.current, []);
  }

  function clear() {
    erase();
    setProblem(null);
    onChange(null);
  }

  async function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const refused = photoTypeError(file.type) ?? fileSizeError(file.size, PHOTO_SOURCE_MAX_BYTES);
    setProblem(refused);
    if (refused) return;
    try {
      const image = await uploadedSignature(file);
      erase();
      onChange({ method: "uploaded", image });
    } catch {
      setProblem(UNREADABLE_FILE);
    }
  }

  // An uploaded image, or the one drawn before this question was hidden and shown again.
  const saved = value?.image && !hasStrokes ? value.image : null;
  const isEmpty = !value && !hasStrokes;
  const message = problem ?? error;
  return (
    <div
      id={id}
      role="group"
      tabIndex={-1}
      aria-labelledby={`${id}-label`}
      aria-describedby={[message ? `${id}-error` : "", `${id}-statement`, `${id}-notice`].filter(Boolean).join(" ")}
      className="flex w-full max-w-128 flex-col gap-3 outline-none"
    >
      <div className="flex flex-col gap-1">
        <div className="flex min-h-11 items-center justify-between gap-4">
          <span id={`${id}-label`} className={fieldLabel}>
            {FIELD_LABEL.signature}
          </span>
          <button
            type="button"
            onClick={clear}
            disabled={isEmpty}
            className={cn(linkButton, "min-h-11 rounded-lg disabled:cursor-default disabled:opacity-40")}
          >
            {CLEAR_LABEL}
          </button>
        </div>
        <p id={`${id}-statement`} className="m-0 text-[0.9375rem] leading-[1.5] font-medium">
          {statement}
        </p>
      </div>

      <div
        className={cn(
          "relative aspect-5/3 overflow-hidden rounded-lg border bg-white",
          message ? "border-destructive-text ring-1 ring-destructive-text" : "border-input",
          EDGE_TO_EDGE[container],
        )}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={PAD_LABEL[isEmpty ? "empty" : "signed"]}
          onPointerDown={saved ? undefined : start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          className={cn(
            "absolute inset-0 size-full cursor-crosshair touch-none select-none [-webkit-touch-callout:none]",
            saved && "invisible",
          )}
        />
        {isEmpty ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 bottom-[22%] border-b-2 border-dashed border-[#8A94A6] pb-2 text-center text-lg leading-[1.3] font-medium text-[#5B6472]"
          >
            {PLACEHOLDER}
          </div>
        ) : null}
        {saved ? (
          // The image is in the page, not in a server that could optimize it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={saved} alt={PAD_LABEL.signed} className="absolute inset-0 size-full object-contain p-3" />
        ) : null}
      </div>
      <p role="status" className="sr-only">
        {value?.image ? SIGNATURE_READY : ""}
      </p>
      {message ? (
        <p id={`${id}-error`} role={problem ? "alert" : undefined} className={fieldError}>
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-sm leading-[1.4] font-medium text-muted-foreground">{OR_UPLOAD}</span>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={cn(
            "inline-flex h-11 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 px-4 text-sm leading-[normal] font-semibold text-foreground",
            shellFocus,
          )}
        >
          {UPLOAD_LABEL}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={PHOTO_SOURCE_TYPES.join(",")}
          onChange={(event) => void choose(event)}
          tabIndex={-1}
          aria-hidden="true"
          className="hidden"
        />
      </div>
      <p id={`${id}-notice`} className={fieldHint}>
        {notice}
      </p>
    </div>
  );
}
