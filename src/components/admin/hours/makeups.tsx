"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useId, useState } from "react";

import { DateControl, Field, FieldGrid, controlA11y } from "@/components/admin/athletes/form-parts";
import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { ErrorText, Sheet, SheetButtons, sheetText } from "@/components/admin/payments/action-sheet";
import { textButton } from "@/components/attendance/styles";
import { badgeTones } from "@/components/payments/styles";
import { longDay } from "@/lib/attendance/dates";
import { timeRange } from "@/lib/groups/blocks";
import { type ConfirmableAction, type GroupClassChange, type MakeupValues, makeupLabel } from "@/lib/hours/hours";

import { useConfirmedChange } from "./confirmed-change";

/*
 * Group classes that do not happen and when they are made up (L75): the admin sets one date
 * for the whole group, leaves it for later, or gives the make-up up. No artboard.
 */

export const MAKEUPS_TITLE = "Clases canceladas y por reponer";
export const MAKEUPS_NOTE = "La reposición dura lo mismo y cuenta en el mes de la clase original.";
export const DATE_REQUIRED = "Elige la fecha y la hora.";

export type MakeupAction = ConfirmableAction<MakeupValues>;

function MakeupRow({ change: item, today, action }: { change: GroupClassChange; today: string; action: MakeupAction }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(item.makeupDate ?? "");
  const [startsAt, setStartsAt] = useState(item.makeupStartsAt ?? item.startsAt);
  const [missing, setMissing] = useState(false);
  const id = useId();
  const change = useConfirmedChange({
    action,
    success: "Reposición guardada",
    onSaved: () => {
      setOpen(false);
      router.refresh();
    },
  });
  const isPending = item.makeup && item.makeupDate === null;
  const label = item.makeupDate ? "Cambiar" : "Poner fecha";
  const original = `${longDay(item.date)} · ${timeRange(item)}`;

  function handleSave() {
    if (!date || !startsAt) return setMissing(true);
    change.submit({ makeup: true, date, startsAt });
  }

  return (
    <li className={cn("flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between", listDivider)}>
      <div className="flex min-w-0 flex-col gap-1">
        <span className={rowName}>{item.groupName}</span>
        <span className={rowMeta}>{`${original} · ${item.reason}`}</span>
        {isPending ? null : <span className={rowMeta}>{makeupLabel(item)}</span>}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        {isPending ? <span className={badgeTones.award}>{makeupLabel(item)}</span> : null}
        <Sheet
          open={open}
          onOpenChange={(next) => {
            if (change.pending) return;
            setOpen(next);
            setMissing(false);
            change.clearError();
          }}
          title={`Reponer la clase de ${item.groupName}`}
          trigger={
            <button type="button" className={textButton} aria-label={`${label} a la reposición de ${item.groupName}, ${original.toLowerCase()}`}>
              {label}
            </button>
          }
        >
          <AlertDialog.Description className={sheetText}>{`En lugar de: ${original}`}</AlertDialog.Description>
          <FieldGrid columns="2-compact">
            <Field id={`${id}-date`} label="Fecha" required>
              <DateControl
                {...controlA11y(`${id}-date`, { required: true })}
                type="date"
                min={today}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
            <Field id={`${id}-time`} label="Hora" required>
              <DateControl
                {...controlA11y(`${id}-time`, { required: true })}
                type="time"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
              />
            </Field>
          </FieldGrid>
          <ErrorText text={change.error ?? (missing && !date ? DATE_REQUIRED : null)} />
          {item.makeup ? (
            <button
              type="button"
              className={cn(textButton, "self-start")}
              disabled={change.pending}
              onClick={() => change.submit({ makeup: false, date: null, startsAt: null })}
            >
              No se va a reponer
            </button>
          ) : null}
          <SheetButtons label="Guardar reposición" pending={change.pending} onSubmit={handleSave} />
        </Sheet>
      </div>
      {change.dialog}
    </li>
  );
}

export function Makeups({
  changes,
  today,
  action,
}: {
  changes: readonly GroupClassChange[];
  today: string;
  action: (id: string, ...args: Parameters<MakeupAction>) => ReturnType<MakeupAction>;
}) {
  if (changes.length === 0) return null;
  return (
    <section className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby="reposiciones">
      <div>
        <h2 id="reposiciones" className="m-0 text-lg leading-[1.3] font-bold">
          {MAKEUPS_TITLE}
        </h2>
        <p className={cn(rowMeta, "mt-2")}>{MAKEUPS_NOTE}</p>
      </div>
      <ul className="m-0 list-none p-0">
        {changes.map((item) => (
          <MakeupRow
            key={`${item.id}-${item.makeup}-${item.makeupDate}-${item.makeupStartsAt}`}
            change={item}
            today={today}
            action={(values, confirmation) => action(item.id, values, confirmation)}
          />
        ))}
      </ul>
    </section>
  );
}
