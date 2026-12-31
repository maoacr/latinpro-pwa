"use client";

import { useId, useRef, useState } from "react";

import { Field } from "@/components/forms/field";
import { fieldControl } from "@/components/forms/styles";

import { ConfirmDialog } from "./confirm-dialog";

/*
 * The designed destructive confirmation ("Admin · movil|tablet|escritorio · grupo borrar"):
 * the button that opens it, what is lost, and the button that does it. With `word`, as in
 * "documentos eliminar todos", that button waits until the word is typed.
 */
export function ConfirmDelete({
  trigger,
  title,
  text,
  confirm,
  word,
  run,
  focusAfter,
}: {
  /** The button that opens the dialog. */
  trigger: React.ReactElement;
  title: string;
  text: string;
  /** Text of the button that deletes. */
  confirm: string;
  /** Has to be typed to delete. */
  word?: string;
  /** Deletes; answers the error to show, or null when it is done. */
  run: (typed: string) => Promise<string | null>;
  /** Takes the focus when what was deleted, and the button with it, are gone. */
  focusAfter?: React.RefObject<HTMLElement | null>;
}) {
  const id = useId();
  const deleted = useRef(false);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    setError(null);
    setTyped("");
  }

  async function handleConfirm() {
    if (pending) return;
    setPending(true);
    setError(null);
    const problem = await run(typed);
    setPending(false);
    setError(problem);
    if (problem !== null) return;
    deleted.current = true;
    handleOpenChange(false);
  }

  return (
    <ConfirmDialog
      danger
      open={open}
      onOpenChange={handleOpenChange}
      trigger={trigger}
      title={title}
      text={text}
      confirm={confirm}
      ready={!word || typed.trim() === word}
      pending={pending}
      error={error}
      onConfirm={() => void handleConfirm()}
      onCloseAutoFocus={(event) => {
        if (!deleted.current || !focusAfter) return;
        deleted.current = false;
        event.preventDefault();
        focusAfter.current?.focus();
      }}
    >
      {word ? (
        <div className="grid grid-rows-[auto_auto]">
          <Field id={id} label={`Escribe ${word} para confirmar`} required>
            <input
              id={id}
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder={word}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              aria-required="true"
              className={fieldControl}
            />
          </Field>
        </div>
      ) : null}
    </ConfirmDialog>
  );
}
