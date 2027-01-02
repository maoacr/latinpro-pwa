"use client";

import { cn } from "cn";
import { ChevronDownIcon, XIcon } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useRef, useState } from "react";

import { Field } from "@/components/admin/athletes/form-parts";
import { adminFocus } from "@/components/admin/athletes/styles";
import { Badge } from "@/components/ui/badge";
import { GROUP_LEVEL_OPTIONS } from "@/lib/training/scope";

/*
 * Levels of the group form (L84), since every level that trains at those hours goes in the
 * same group. No artboard has more than one level. The owner asked for small tags with an X
 * inside a simple field: a menu adds a level and each tag takes its own away.
 *
 * The field looks like the other ones and grows only when the tags need another line. The
 * buttons are 32 px high and answer to touch in 44 px (`touchArea`).
 */

export const LEVELS_HINT = "Agrega todos los que entrenan juntos en este horario.";
export const ADD_FIRST_LEVEL = "Agrega un nivel";
export const ADD_LEVEL = "Agregar";
export const ALL_LEVELS_ADDED = "Ya están todos";

const touchArea = "relative before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']";

export function LevelsField({
  id,
  label,
  values,
  error,
  onChange,
}: {
  id: string;
  label: string;
  /** Values of GROUP_LEVEL_OPTIONS. */
  values: readonly string[];
  error?: string;
  /** Receives the values in the order of GROUP_LEVEL_OPTIONS. */
  onChange: (values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);

  const added = GROUP_LEVEL_OPTIONS.filter(({ value }) => values.includes(value));
  const available = GROUP_LEVEL_OPTIONS.filter(({ value }) => !values.includes(value));
  const full = available.length === 0;

  const change = (isAdded: (value: string) => boolean) =>
    onChange(GROUP_LEVEL_OPTIONS.map(({ value }) => value).filter(isAdded));

  function add({ value, label: name }: (typeof GROUP_LEVEL_OPTIONS)[number]) {
    change((item) => item === value || values.includes(item));
    setAnnouncement(`${name} agregado.`);
  }

  function remove({ value, label: name }: (typeof GROUP_LEVEL_OPTIONS)[number], tag: Element | null) {
    // The button that has the focus is about to go: move it to the next tag, or to the menu.
    const neighbor = tag?.nextElementSibling ?? tag?.previousElementSibling;
    (neighbor?.querySelector("button") ?? addButton.current)?.focus();
    change((item) => item !== value && values.includes(item));
    setAnnouncement(`${name} quitado.`);
  }

  return (
    <Field id={id} label={label} required hint={LEVELS_HINT} error={error}>
      <div
        data-slot="levels-control"
        className={cn(
          "flex min-h-control flex-wrap items-center gap-x-1.5 gap-y-3 rounded-inner border border-input bg-background/50 px-1.5 py-[calc((var(--size-control)-2.125rem)/2)]",
          error && "border-destructive-text ring-1 ring-destructive-text",
        )}
      >
        {added.length ? (
          <ul role="list" aria-label="Niveles agregados" className="contents">
            {added.map((option) => (
              <li key={option.value} className="flex">
                <Badge className="h-8 gap-0 overflow-visible bg-primary/35 px-0 py-0 pl-2.5 text-primary-foreground">
                  {option.label}
                  <button
                    type="button"
                    aria-label={`Quitar ${option.label}`}
                    onClick={(event) => remove(option, event.currentTarget.closest("li"))}
                    className={cn(
                      "flex h-8 w-7 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-primary-foreground hover:bg-primary-foreground/10",
                      touchArea,
                      "before:-inset-x-2",
                      adminFocus,
                    )}
                  >
                    <XIcon aria-hidden="true" className="size-3.5" />
                  </button>
                </Badge>
              </li>
            ))}
          </ul>
        ) : null}
        <DropdownMenu.Root modal={false} open={open} onOpenChange={(next) => setOpen(next && !full)}>
          <DropdownMenu.Trigger
            ref={addButton}
            id={id}
            type="button"
            aria-labelledby={`${id}-label ${id}-add`}
            aria-describedby={[error ? `${id}-error` : null, `${id}-hint`].filter(Boolean).join(" ")}
            aria-disabled={full || undefined}
            className={cn(
              "flex h-8 flex-1 cursor-pointer items-center justify-between rounded-inner border-0 bg-transparent text-left font-medium whitespace-nowrap text-muted-foreground aria-disabled:cursor-default",
              added.length ? "min-w-21 gap-1 px-1 type-meta" : "min-w-28 gap-2 px-2.5 type-body",
              touchArea,
              adminFocus,
            )}
          >
            <span id={`${id}-add`}>{full ? ALL_LEVELS_ADDED : added.length ? ADD_LEVEL : ADD_FIRST_LEVEL}</span>
            {full ? null : <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0" />}
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={14}
              collisionPadding={16}
              className="z-50 max-h-(--radix-dropdown-menu-content-available-height) w-(--radix-dropdown-menu-trigger-width) min-w-44 overflow-y-auto rounded-inner border border-border bg-popover p-1 text-popover-foreground shadow-md"
            >
              {available.map((option) => (
                <DropdownMenu.Item
                  key={option.value}
                  onSelect={() => add(option)}
                  className="flex min-h-11 cursor-pointer items-center rounded-inner px-3 type-body font-medium outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  {option.label}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </Field>
  );
}
