"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import {
  BusyButton,
  CheckField,
  DateControl,
  Field,
  FieldGrid,
  FormActions,
  SelectControl,
  ServerAlert,
  controlA11y,
} from "@/components/admin/athletes/form-parts";
import { fieldControl, listDivider, rowMeta, rowName, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { textButton } from "@/components/attendance/styles";
import { badgeTones } from "@/components/payments/styles";
import { longDay } from "@/lib/attendance/dates";
import type { Holiday } from "@/lib/hours/holidays";
import {
  type ConfirmableAction,
  type ExceptionErrors,
  type ExceptionValues,
  type HoursException,
  type HoursExceptionKind,
  type Owner,
  REASON_MAX,
  datesLabel,
  exceptionErrors,
  exceptionHours,
  exceptionSchema,
} from "@/lib/hours/hours";
import { holidayReason } from "@/lib/hours/reasons";

import { useConfirmedChange } from "./confirmed-change";
import { ReasonField } from "./reason-field";

/*
 * Dates that are not a usual week (ADR-0038): closures and extra hours of the academy or of
 * a coach, and the holidays, which the app offers and the admin decides. No artboard: the
 * rows and fields of the other admin screens.
 */

type Words = { title: string; empty: string; add: string; kinds: Record<HoursExceptionKind, string>; reasonHint: string };

export const ACADEMY_WORDS: Words = {
  title: "Cierres y fechas especiales",
  empty: "No hay cierres programados.",
  add: "Agregar cierre o fecha",
  kinds: { closed: "La academia cierra", open: "Abre horas extra" },
  reasonHint: "Las deportistas y los entrenadores lo leen.",
};

export const COACH_WORDS: Words = {
  title: "Fechas especiales",
  empty: "No tiene fechas especiales.",
  add: "Agregar fecha",
  kinds: { closed: "No da clases", open: "Da clases en horas extra" },
  reasonHint: "Solo lo ven los administradores y el entrenador.",
};

export const FOLLOWER_WORDS: Words = { ...COACH_WORDS, title: "Fechas sin personalizadas", empty: "Ninguna por ahora." };

const EMPTY: ExceptionValues = {
  kind: "closed",
  fromDate: "",
  toDate: "",
  allDay: true,
  startsAt: "",
  endsAt: "",
  reason: "",
};

function ExceptionForm({
  owner,
  words,
  onlyClosures,
  today,
  action,
  onClose,
}: {
  owner: Owner;
  words: Words;
  onlyClosures: boolean;
  today: string;
  action: ConfirmableAction<ExceptionValues>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<ExceptionErrors>({});
  const change = useConfirmedChange({
    action,
    success: "Fecha guardada",
    onSaved: () => {
      onClose();
      router.refresh();
    },
  });
  const baseId = useId();
  const idOf = (field: keyof ExceptionValues) => `${baseId}-${field}`;
  const withHours = values.kind === "open" || !values.allDay;
  const reasonRequired = owner === null && values.kind === "closed";

  function update<K extends keyof ExceptionValues>(field: K, value: ExceptionValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = exceptionSchema(owner, today).safeParse(values);
    if (!parsed.success) {
      const next = exceptionErrors(parsed.error);
      setErrors(next);
      const first = (Object.keys(EMPTY) as Array<keyof ExceptionValues>).find((field) => next[field]);
      if (first) document.getElementById(idOf(first))?.focus();
      return;
    }
    change.submit(values);
  }

  const date = (field: "fromDate" | "toDate", label: string, required: boolean) => (
    <Field id={idOf(field)} label={label} required={required} error={errors[field]} announceError>
      <DateControl
        {...controlA11y(idOf(field), { error: errors[field], required })}
        type="date"
        min={field === "toDate" && values.fromDate ? values.fromDate : today}
        value={values[field]}
        onChange={(event) => update(field, event.target.value)}
      />
    </Field>
  );
  const time = (field: "startsAt" | "endsAt", label: string) => (
    <Field id={idOf(field)} label={label} required error={errors[field]} announceError>
      <DateControl
        {...controlA11y(idOf(field), { error: errors[field], required: true })}
        type="time"
        value={values[field]}
        onChange={(event) => update(field, event.target.value)}
      />
    </Field>
  );

  return (
    <form noValidate onSubmit={handleSubmit} aria-label={words.add} className="flex flex-col gap-6">
      <ServerAlert message={change.error} />
      <FieldGrid>
        {onlyClosures ? null : (
          <Field id={idOf("kind")} label="Qué pasa" required>
            <SelectControl
              {...controlA11y(idOf("kind"), { required: true })}
              value={values.kind}
              onChange={(event) => update("kind", event.target.value as HoursExceptionKind)}
            >
              <option value="closed">{words.kinds.closed}</option>
              <option value="open">{words.kinds.open}</option>
            </SelectControl>
          </Field>
        )}
        {owner === null ? (
          <ReasonField
            id={idOf("reason")}
            required={reasonRequired}
            hint={words.reasonHint}
            error={errors.reason}
            maxLength={REASON_MAX}
            onChange={(value) => update("reason", value)}
          />
        ) : (
          <Field
            id={idOf("reason")}
            label="Motivo"
            required={reasonRequired}
            error={errors.reason}
            hint={words.reasonHint}
            announceError
          >
            <input
              {...controlA11y(idOf("reason"), { error: errors.reason, hint: true, required: reasonRequired })}
              type="text"
              autoComplete="off"
              value={values.reason}
              onChange={(event) => update("reason", event.target.value)}
              className={fieldControl}
            />
          </Field>
        )}
      </FieldGrid>
      <FieldGrid>
        {date("fromDate", "Primer día", true)}
        {date("toDate", "Último día, si son varios", false)}
      </FieldGrid>
      <FieldGrid>
        {values.kind === "closed" ? (
          <CheckField id={idOf("allDay")} label="Todo el día" checked={values.allDay} onChange={(checked) => update("allDay", checked)} />
        ) : null}
      </FieldGrid>
      {withHours ? (
        <FieldGrid columns="2-compact">
          {time("startsAt", "Desde")}
          {time("endsAt", "Hasta")}
        </FieldGrid>
      ) : null}
      <FormActions>
        <BusyButton pending={change.pending}>Guardar fecha</BusyButton>
        <button type="button" onClick={onClose} disabled={change.pending} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </button>
      </FormActions>
      {change.dialog}
    </form>
  );
}

function ExceptionRow({
  item,
  words,
  remove,
}: {
  item: HoursException;
  words: Words;
  remove: ConfirmableAction<string>;
}) {
  const router = useRouter();
  const change = useConfirmedChange({ action: remove, success: "Fecha quitada", onSaved: () => router.refresh() });
  return (
    <li className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
      <div className="flex min-w-0 flex-col gap-1">
        <span className={rowName}>{datesLabel(item)}</span>
        <span className={rowMeta}>
          {[words.kinds[item.kind], exceptionHours(item), item.reason].filter(Boolean).join(" · ")}
        </span>
        {change.error ? <ServerAlert message={change.error} /> : null}
      </div>
      <button
        type="button"
        aria-label={`Quitar: ${datesLabel(item)}`}
        disabled={change.pending}
        aria-busy={change.pending || undefined}
        onClick={() => change.submit(item.id)}
        className={cn(textButton, "shrink-0")}
      >
        Quitar
      </button>
      {change.dialog}
    </li>
  );
}

export function HoursExceptions({
  owner,
  words,
  onlyClosures = false,
  exceptions,
  today,
  save,
  remove,
}: {
  owner: Owner;
  words: Words;
  /** A coach who follows the academy has no extra hours of her own to add. */
  onlyClosures?: boolean;
  exceptions: readonly HoursException[];
  today: string;
  save: ConfirmableAction<ExceptionValues>;
  remove: ConfirmableAction<string>;
}) {
  const [adding, setAdding] = useState(false);
  const titleId = useId();
  return (
    <section className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby={titleId}>
      <h2 id={titleId} className="m-0 text-lg leading-[1.3] font-bold">
        {words.title}
      </h2>
      {exceptions.length ? (
        <ul className="m-0 list-none p-0">
          {exceptions.map((item) => (
            <ExceptionRow key={item.id} item={item} words={words} remove={remove} />
          ))}
        </ul>
      ) : (
        <p className={rowMeta}>{words.empty}</p>
      )}
      {adding ? (
        <ExceptionForm owner={owner} words={words} onlyClosures={onlyClosures} today={today} action={save} onClose={() => setAdding(false)} />
      ) : (
        <div className="flex">
          <button type="button" onClick={() => setAdding(true)} className={cn(secondaryButton, "w-full md:w-auto")}>
            {words.add}
          </button>
        </div>
      )}
    </section>
  );
}

/* -- Holidays ------------------------------------------------------------------------- */

export const HOLIDAYS_TITLE = "Próximos festivos";
export const HOLIDAYS_NOTE = "La app no cierra sola: decide tú si la academia abre ese día.";

function HolidayRow({ holiday, closed, save }: { holiday: Holiday; closed: boolean; save: ConfirmableAction<ExceptionValues> }) {
  const router = useRouter();
  const change = useConfirmedChange({ action: save, success: "Festivo cerrado", onSaved: () => router.refresh() });
  return (
    <li className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
      <div className="flex min-w-0 flex-col gap-1">
        <span className={rowName}>{longDay(holiday.date)}</span>
        <span className={rowMeta}>{holiday.name}</span>
        {change.error ? <ServerAlert message={change.error} /> : null}
      </div>
      {closed ? (
        <span className={badgeTones.neutral}>Cerrado</span>
      ) : (
        <button
          type="button"
          aria-label={`Cerrar el ${longDay(holiday.date).toLowerCase()}`}
          disabled={change.pending}
          aria-busy={change.pending || undefined}
          onClick={() =>
            change.submit({ ...EMPTY, fromDate: holiday.date, reason: holidayReason(holiday.name) })
          }
          className={cn(textButton, "shrink-0")}
        >
          Cerrar
        </button>
      )}
      {change.dialog}
    </li>
  );
}

export function Holidays({
  holidays,
  save,
}: {
  holidays: ReadonlyArray<Holiday & { closed: boolean }>;
  save: ConfirmableAction<ExceptionValues>;
}) {
  if (holidays.length === 0) return null;
  return (
    <section className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby="festivos">
      <div>
        <h2 id="festivos" className="m-0 text-lg leading-[1.3] font-bold">
          {HOLIDAYS_TITLE}
        </h2>
        <p className={cn(rowMeta, "mt-2")}>{HOLIDAYS_NOTE}</p>
      </div>
      <ul className="m-0 list-none p-0">
        {holidays.map(({ closed, ...holiday }) => (
          <HolidayRow key={holiday.date} holiday={holiday} closed={closed} save={save} />
        ))}
      </ul>
    </section>
  );
}
