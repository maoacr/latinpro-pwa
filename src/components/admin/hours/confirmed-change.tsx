"use client";

import { cn } from "cn";
import { AlertDialog } from "radix-ui";
import { useId, useState } from "react";
import { toast } from "sonner";

import { listDivider, primaryButton, rowMeta, rowName, secondaryButton } from "@/components/admin/athletes/styles";
import { shellGlass, shellSoftText } from "@/components/app-shell/shell-styles";
import { choiceItem, choiceTrack } from "@/components/attendance/styles";
import { fieldError, fieldLabel } from "@/components/forms/styles";
import { longDay } from "@/lib/attendance/dates";
import { timeRange } from "@/lib/groups/blocks";
import { type Weekday, weekdayName } from "@/lib/groups/week";
import { type Affected, CHANGE_ERROR, type ChangeResult, type ConfirmableAction } from "@/lib/hours/hours";
import { classCount } from "@/lib/personalized/classes";

/*
 * A change of the admin that can take classes away (ADR-0038). The first time the action
 * answers what it would affect and changes nothing; this dialog shows it, asks whether the
 * group classes are made up (L75) and sends the change again with exactly what was seen.
 * No artboard: built from the confirmation sheets.
 */

export const AFFECTED_TITLE = "Este cambio afecta clases";
export const CLASSES_TITLE = "Personalizadas que se cancelan";
export const CLASSES_NOTE = "Cada deportista recupera su clase y la puede agendar de nuevo.";
export const WITHOUT_COACH_TITLE = "Personalizadas que quedan sin entrenador";
export const WITHOUT_COACH_NOTE = "La clase sigue a la misma hora. Asígnale otro entrenador en “Personalizados”.";
export const GROUP_CLASSES_TITLE = "Clases de grupo que no se dan";
export const MAKEUP_QUESTION = "¿Se reponen?";
export const MAKEUP_REQUIRED = "Elige si se reponen o no.";
/** Said of one class or of several. */
export const MAKEUP_WORDS = {
  one: {
    question: "¿Se repone?",
    yes: "Se repone",
    no: "No se repone",
    yesHint: "Después le pones fecha y hora en “Horario de la academia”.",
    noHint: "No se les descuenta a las deportistas de su paquete.",
  },
  many: {
    question: MAKEUP_QUESTION,
    yes: "Se reponen",
    no: "No se reponen",
    yesHint: "Después les pones fecha y hora en “Horario de la academia”.",
    noHint: "No se les descuentan a las deportistas de su paquete.",
  },
} as const;
export const GROUPS_TITLE = "Grupos que quedan por fuera";
export const GROUPS_NOTE = "Siguen con su horario hasta que lo cambies en “Grupos y horarios”.";

const heading = "m-0 text-[0.9375rem] leading-[normal] font-bold";
const text = cn("m-0 text-sm leading-[1.5] font-medium", shellSoftText);

function Block({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h3 className={heading}>{title}</h3>
      <ul className="m-0 max-h-52 list-none overflow-y-auto p-0" tabIndex={0} aria-label={title}>
        {children}
      </ul>
      {note ? <p className={text}>{note}</p> : null}
    </section>
  );
}

function Row({ name, meta }: { name: string; meta: string }) {
  return (
    <li className={cn("flex flex-col gap-1 py-2", listDivider)}>
      <span className={rowName}>{name}</span>
      <span className={rowMeta}>{meta}</span>
    </li>
  );
}

function ClassBlock({ title, note, classes }: { title: string; note: string; classes: Affected["classes"] }) {
  if (classes.length === 0) return null;
  return (
    <Block title={title} note={note}>
      {classes.map((item) => (
        <Row
          key={item.id}
          name={item.athleteName}
          meta={[longDay(item.date), timeRange(item), item.coachName ? `con ${item.coachName}` : null].filter(Boolean).join(" · ")}
        />
      ))}
    </Block>
  );
}

export function MakeupChoice({
  of,
  value,
  error,
  onChange,
}: {
  of: keyof typeof MAKEUP_WORDS;
  value: boolean | null;
  error: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  const words = MAKEUP_WORDS[of];
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className={fieldLabel}>
        {words.question}
      </span>
      <div role="group" aria-labelledby={id} className={cn(choiceTrack, "w-full")}>
        {[
          { label: words.yes, makeup: true },
          { label: words.no, makeup: false },
        ].map(({ label, makeup }) => (
          <button
            key={label}
            type="button"
            aria-pressed={value === makeup}
            onClick={() => onChange(makeup)}
            className={cn(choiceItem, "h-10 flex-1 text-sm")}
          >
            {label}
          </button>
        ))}
      </div>
      {value === null ? null : <p className={text}>{value ? words.yesHint : words.noHint}</p>}
      {error ? (
        <p role="alert" className={fieldError}>
          {MAKEUP_REQUIRED}
        </p>
      ) : null}
    </div>
  );
}

export function AffectedDialog({
  affected,
  pending,
  onConfirm,
  onClose,
}: {
  affected: Affected;
  pending: boolean;
  onConfirm: (makeup: boolean | null) => void;
  onClose: () => void;
}) {
  const [makeup, setMakeup] = useState<boolean | null>(null);
  const [missing, setMissing] = useState(false);
  const { classes, groupClasses, groups } = affected;

  function confirm() {
    if (groupClasses.length > 0 && makeup === null) return setMissing(true);
    onConfirm(makeup);
  }

  return (
    <AlertDialog.Root open onOpenChange={(open) => (open || pending ? undefined : onClose())}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-[1.75rem] bg-card/95 p-7 text-foreground md:w-120",
            shellGlass,
          )}
        >
          <AlertDialog.Title className="m-0 text-xl leading-[1.25] font-bold">{AFFECTED_TITLE}</AlertDialog.Title>
          <AlertDialog.Description className={text}>Revísalas antes de confirmar.</AlertDialog.Description>
          <ClassBlock title={CLASSES_TITLE} note={CLASSES_NOTE} classes={classes.filter(({ keepsClass }) => !keepsClass)} />
          <ClassBlock title={WITHOUT_COACH_TITLE} note={WITHOUT_COACH_NOTE} classes={classes.filter(({ keepsClass }) => keepsClass)} />
          {groupClasses.length ? (
            <>
              <Block title={GROUP_CLASSES_TITLE}>
                {groupClasses.map(({ name, count }) => (
                  <Row key={name} name={name} meta={classCount(count)} />
                ))}
              </Block>
              <MakeupChoice
                of="many"
                value={makeup}
                error={missing}
                onChange={(value) => {
                  setMakeup(value);
                  setMissing(false);
                }}
              />
            </>
          ) : null}
          {groups.length ? (
            <Block title={GROUPS_TITLE} note={GROUPS_NOTE}>
              {groups.map((group) => (
                <Row
                  key={`${group.name}-${group.weekday}-${group.startsAt}`}
                  name={group.name}
                  meta={`${weekdayName(group.weekday as Weekday)} · ${timeRange(group)}`}
                />
              ))}
            </Block>
          ) : null}
          <div className="mt-1 flex flex-col gap-3">
            <button type="button" className={primaryButton} disabled={pending} aria-busy={pending || undefined} onClick={confirm}>
              Confirmar cambio
            </button>
            <AlertDialog.Cancel className={secondaryButton} disabled={pending}>
              Volver
            </AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function useConfirmedChange<V>({
  action,
  success,
  onSaved,
}: {
  action: ConfirmableAction<V>;
  /** Toast text. */
  success: string;
  onSaved?: (values: V) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState<{ values: V; affected: Affected } | null>(null);

  async function send(values: V, confirmation: Parameters<ConfirmableAction<V>>[1]) {
    if (pending) return;
    setPending(true);
    setError(null);
    let result: ChangeResult;
    try {
      result = await action(values, confirmation);
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status === "confirm") return setAsked({ values, affected: result.affected });
    setAsked(null);
    if (result.status === "error") return setError(result.message ?? CHANGE_ERROR);
    toast.success(success);
    onSaved?.(values);
  }

  return {
    pending,
    error,
    clearError: () => setError(null),
    submit: (values: V) => void send(values, null),
    dialog: asked ? (
      <AffectedDialog
        // Asked again with another list: a new question.
        key={asked.affected.classes.map(({ id }) => id).join()}
        affected={asked.affected}
        pending={pending}
        onConfirm={(makeup) =>
          void send(asked.values, { classIds: asked.affected.classes.map(({ id }) => id), makeup })
        }
        onClose={() => setAsked(null)}
      />
    ) : null,
  };
}
