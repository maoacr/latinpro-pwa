"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import {
  REASON_SUMMARY,
  ReasonFields,
  cardText,
  cardTitle,
  dangerButton,
  dangerCard,
  infoCard,
} from "@/components/admin/accounts/status-parts";
import {
  BusyButton,
  ErrorSummary,
  Field,
  FormActions,
  SelectControl,
  ServerAlert,
  controlA11y,
} from "@/components/admin/athletes/form-parts";
import { primaryButton, rowMeta, secondaryButton, sectionCard, warningNote } from "@/components/admin/athletes/styles";
import { useConfirmedChange } from "@/components/admin/hours/confirmed-change";
import { shellDangerText } from "@/components/app-shell/shell-styles";
import {
  type ReactivateCoachAction,
  type RetireCoachErrors,
  type RetireCoachValues,
  parseRetireCoach,
} from "@/lib/coaches/leave";
import { COACHES_PATH, NEW_COACH_PATH, coachPath } from "@/lib/coaches/schema";
import type { CoachOption, Group } from "@/lib/groups/groups";
import { scheduleLabel } from "@/lib/groups/week";
import type { ConfirmableAction } from "@/lib/hours/hours";

/*
 * "Admin · movil|tablet|escritorio · entrenador dar de baja", with two changes of the rules:
 * it asks for the reason (L56), and her groups are not left without a coach, because a group
 * always has one (ADR-0010): the admin chooses who takes each. The booked classes that are
 * lost are shown before anything changes (ADR-0038).
 *
 * "Reactivar entrenador" has no artboard: it is the one of "deportista reactivar".
 */

export const RETIRED = "El entrenador quedó dado de baja";
export const REACTIVATED = "El entrenador quedó activo";
export const RETIRE_TEXT =
  "Pierde el acceso y sale de la lista, y sus próximas clases personalizadas quedan sin entrenador: asígnales otro en “Personalizados”. Su historial se conserva y lo puedes reactivar.";
export const NO_OTHER_COACH = "No hay otro entrenador activo que siga con sus grupos. Crea uno, o borra esos grupos en “Grupos y horarios”.";
export const REPLACEMENT_PLACEHOLDER = "Selecciona un entrenador";
export const REACTIVATE_TEXT =
  "Recupera el acceso con el mismo usuario y conserva sus horas. Vuelve sin grupos: asígnaselos en “Grupos y horarios”.";

export function groupsText(count: number): string {
  if (count === 0) return "No tiene grupos asignados.";
  if (count === 1) return "Tiene 1 grupo asignado. Elige quién sigue con él.";
  return `Tiene ${count} grupos asignados. Elige quién sigue con cada uno.`;
}

const NO_ERRORS: RetireCoachErrors = { reason: {}, replacements: {} };

export function RetireCoachForm({
  coachId,
  name,
  groups,
  coaches,
  action,
}: {
  coachId: string;
  name: string;
  groups: readonly Group[];
  /** The other active coaches. */
  coaches: readonly CoachOption[];
  action: ConfirmableAction<RetireCoachValues>;
}) {
  const router = useRouter();
  const id = useId();
  const [values, setValues] = useState<RetireCoachValues>({ reasonKind: "", reasonText: "", replacements: {} });
  const [errors, setErrors] = useState(NO_ERRORS);
  const [version, setVersion] = useState(0);
  const change = useConfirmedChange<RetireCoachValues>({
    action,
    success: RETIRED,
    onSaved: () => router.push(COACHES_PATH),
  });

  const idOf = (field: string) => `${id}-${field}`;
  const groupLabel = (group: Group) => `Quién sigue con ${group.name}`;
  const allErrors = { ...errors.reason, ...errors.replacements };
  const summary = [...REASON_SUMMARY, ...groups.map((group) => [group.id, groupLabel(group)] as const)]
    .filter(([field]) => allErrors[field])
    .map(([field, label]) => ({ href: `#${idOf(field)}`, text: `${label}: ${allErrors[field]}` }));

  function clear(part: keyof RetireCoachErrors, field: string) {
    setErrors((current) => ({ ...current, [part]: { ...current[part], [field]: undefined } }));
  }

  function submit() {
    const parsed = parseRetireCoach(values, groups.map((group) => group.id));
    if (parsed.success) {
      setErrors(NO_ERRORS);
      return change.submit(values);
    }
    change.clearError();
    setErrors(parsed.errors);
    setVersion((current) => current + 1);
  }

  const stuck = groups.length > 0 && coaches.length === 0;

  return (
    <form
      noValidate
      aria-label="Dar de baja"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-section"
    >
      <section className={dangerCard} aria-labelledby={idOf("title")}>
        <h3 id={idOf("title")} className={cn(cardTitle, shellDangerText)}>
          ¿Dar de baja a {name}?
        </h3>
        <p className={cardText}>{RETIRE_TEXT}</p>
        <p className={cn(cardText, "font-semibold")}>{groupsText(groups.length)}</p>
      </section>

      {stuck ? (
        <>
          <div role="note" className={warningNote}>
            {NO_OTHER_COACH}
          </div>
          <FormActions>
            <Link href={NEW_COACH_PATH} className={cn(primaryButton, "w-full md:w-auto")}>
              Nuevo entrenador
            </Link>
            <Link href={coachPath(coachId)} className={cn(secondaryButton, "w-full md:w-auto")}>
              Cancelar
            </Link>
          </FormActions>
        </>
      ) : (
        <>
          <ServerAlert message={change.error} />
          <ErrorSummary id={idOf("summary")} items={summary} version={version} />
          <section className={cn(sectionCard, "flex flex-col gap-4")} aria-label="Motivo y grupos">
            <ReasonFields
              form={{
                idOf,
                errors: errors.reason,
                describedBy: (field) => (errors.reason[field] ? `${idOf(field)}-error` : undefined),
                invalid: (field) => (errors.reason[field] ? true : undefined),
              }}
              values={values}
              onChange={(field, value) => {
                setValues((current) => ({ ...current, [field]: value }));
                clear("reason", field);
              }}
            />
            {groups.map((group) => {
              const error = errors.replacements[group.id];
              return (
                <Field
                  key={group.id}
                  id={idOf(group.id)}
                  label={groupLabel(group)}
                  required
                  hint={scheduleLabel(group.slots)}
                  error={error}
                >
                  <SelectControl
                    {...controlA11y(idOf(group.id), { error, hint: group.slots.length > 0, required: true })}
                    value={values.replacements[group.id] ?? ""}
                    onChange={({ target: { value } }) => {
                      setValues((current) => ({ ...current, replacements: { ...current.replacements, [group.id]: value } }));
                      clear("replacements", group.id);
                    }}
                  >
                    <option value="">{REPLACEMENT_PLACEHOLDER}</option>
                    {coaches.map((coach) => (
                      <option key={coach.id} value={coach.id}>
                        {coach.name}
                      </option>
                    ))}
                  </SelectControl>
                </Field>
              );
            })}
          </section>
          <FormActions>
            <BusyButton pending={change.pending} className={cn("md:flex-1", dangerButton)}>
              Dar de baja
            </BusyButton>
            <Link href={coachPath(coachId)} className={cn(secondaryButton, "w-full md:w-auto")}>
              Cancelar
            </Link>
          </FormActions>
        </>
      )}
      {change.dialog}
    </form>
  );
}

export function ReactivateCoachForm({
  coachId,
  name,
  reason,
  action,
}: {
  coachId: string;
  name: string;
  reason: string | null;
  action: ReactivateCoachAction;
}) {
  const router = useRouter();
  const id = useId();
  const change = useConfirmedChange<null>({
    action,
    success: REACTIVATED,
    onSaved: () => router.push(coachPath(coachId)),
  });

  return (
    <form
      noValidate
      aria-label="Reactivar entrenador"
      onSubmit={(event) => {
        event.preventDefault();
        change.submit(null);
      }}
      className="flex flex-col gap-section"
    >
      <section className={infoCard} aria-labelledby={`${id}-title`}>
        <h3 id={`${id}-title`} className={cardTitle}>
          Reactivar a {name}
        </h3>
        <p className={cardText}>{REACTIVATE_TEXT}</p>
      </section>
      <ServerAlert message={change.error} />
      <section className={cn(sectionCard, "flex flex-col gap-1")} aria-label="Estado actual">
        <p className={rowMeta}>Motivo de la baja</p>
        <p className="m-0 type-body leading-normal font-semibold">{reason}</p>
      </section>
      <FormActions>
        <BusyButton pending={change.pending}>Reactivar</BusyButton>
        <Link href={coachPath(coachId)} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
    </form>
  );
}
