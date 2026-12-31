"use client";

import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import { useId } from "react";

import {
  EmergencyStepFields,
  type FieldsProps,
  GuardianStepFields,
  HomeFields,
  PhoneField,
  errorItems,
} from "@/components/onboarding/data-fields";
import {
  type AdditionalData,
  type AdditionalErrors,
  type AdditionalGroup,
  EMPTY_HOME,
  NO_ADDITIONAL_DATA,
} from "@/lib/athletes/additional-data";
import { EMPTY_STEP_VALUES, bogotaToday } from "@/lib/onboarding/schema";
import { contradictsMinorMark } from "@/lib/people/age";

import { DateControl, Field, FieldGrid, controlA11y } from "./form-parts";
import { adminFocus, note, optionalTag, rowMeta, secondaryButton, sectionCard } from "./styles";

/*
 * "Datos adicionales (opcional)" of "Nueva deportista" (brief 6.2, ADR-0036): closed until the admin
 * opens it. The birth date and the phone go alone; the address, the guardian and the emergency
 * contact are added one by one, like the second guardian, and then their required fields are.
 */

export const ADDITIONAL_TITLE = "Datos adicionales";
export const ADDITIONAL_TEXT = "Fecha de nacimiento, celular, dirección, acudiente y contacto de emergencia.";
export const ADDITIONAL_NOTE =
  "La deportista revisa estos datos y completa el resto en su primer ingreso. Los datos de salud los llenan ella o su acudiente, después de aceptar los términos.";
export const minorHint = (isAdult: boolean) =>
  isAdult
    ? "Con esta fecha es menor de edad y marcaste “Es adulta”."
    : "Con esta fecha es mayor de edad y no marcaste “Es adulta”.";

type OptionalGroup = "home" | "guardian" | "emergency";

const GROUPS: Record<OptionalGroup, { title: string; add: string; remove: string; empty: Partial<AdditionalData> }> = {
  home: { title: "Dirección", add: "Agregar dirección", remove: "Quitar dirección", empty: { home: EMPTY_HOME } },
  guardian: {
    title: "Acudiente",
    add: "Agregar acudiente",
    remove: "Quitar acudiente",
    empty: { guardian: EMPTY_STEP_VALUES.acudiente },
  },
  emergency: {
    title: "Contacto de emergencia",
    add: "Agregar contacto de emergencia",
    remove: "Quitar contacto de emergencia",
    empty: { emergency: EMPTY_STEP_VALUES.emergencia },
  },
};

const idIn = (baseId: string, group: AdditionalGroup) => (field: string) => `${baseId}-${group}-${field}`;

/** Lines of the error summary of the form, with the group each field belongs to. */
export function additionalErrorItems(errors: AdditionalErrors, baseId: string) {
  return (["personal", "home", "guardian", "emergency"] as const).flatMap((group) =>
    errorItems(errors[group] ?? {}, idIn(baseId, group)).map(({ href, text }) => ({
      href,
      text: group === "personal" ? text : `${GROUPS[group].title}, ${text}`,
    })),
  );
}

function GroupSection({
  group,
  added,
  onAdd,
  onRemove,
  children,
}: {
  group: OptionalGroup;
  added: boolean;
  onAdd: () => void;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const { title, add, remove } = GROUPS[group];
  if (!added) {
    return (
      <button type="button" onClick={onAdd} className={cn(secondaryButton, "w-full")}>
        {add}
      </button>
    );
  }
  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-4 border-t border-primary-foreground/8 pt-6">
      <h4 id={titleId} className="m-0 text-base leading-[normal] font-bold">
        {title}
      </h4>
      {children}
      <button type="button" onClick={onRemove} className={cn(secondaryButton, "w-full")}>
        {remove}
      </button>
    </div>
  );
}

export function AdditionalDataFields({
  baseId,
  isAdult,
  open,
  onToggle,
  values,
  errors,
  onChange,
  onClearError,
}: {
  baseId: string;
  isAdult: boolean;
  open: boolean;
  onToggle: () => void;
  values: AdditionalData;
  errors: AdditionalErrors;
  onChange: (change: (current: AdditionalData) => AdditionalData) => void;
  /** A field that changed, or a whole group that was removed. */
  onClearError: (group: AdditionalGroup, field?: string) => void;
}) {
  const panelId = `${baseId}-adicionales`;
  const titleId = `${panelId}-titulo`;
  const hasData = JSON.stringify(values) !== JSON.stringify(NO_ADDITIONAL_DATA);
  const set = (change: Partial<AdditionalData>) => onChange((current) => ({ ...current, ...change }));

  /** What the fields of a group need. */
  function form<G extends OptionalGroup>(
    group: G,
    data: NonNullable<AdditionalData[G]>,
  ): FieldsProps<NonNullable<AdditionalData[G]>> {
    return {
      values: data,
      errors: errors[group] ?? {},
      idOf: idIn(baseId, group),
      onChange: (field, value) => {
        onChange((current) => ({ ...current, [group]: { ...(current[group] ?? data), [field]: value } }));
        onClearError(group, field);
      },
    };
  }
  const section = (group: OptionalGroup) => ({
    group,
    onAdd: () => set(GROUPS[group].empty),
    onRemove: () => {
      set({ [group]: null });
      onClearError(group);
    },
  });

  const personalId = idIn(baseId, "personal");
  const personalErrors = errors.personal ?? {};
  const isReviewed = contradictsMinorMark(values.birthDate, !isAdult, bogotaToday());
  const { home, guardian, emergency } = values;

  return (
    <section className={sectionCard} aria-labelledby={titleId}>
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-labelledby={titleId}
          aria-describedby={`${panelId}-texto`}
          onClick={onToggle}
          className={cn(
            "flex w-full cursor-pointer items-center justify-between gap-4 rounded-lg border-0 bg-transparent p-0 text-left text-foreground",
            adminFocus,
          )}
        >
          <span className="flex min-w-0 flex-col gap-1">
            <span id={titleId} className="text-lg leading-[1.3] font-bold">
              {ADDITIONAL_TITLE}
            </span>
            <span id={`${panelId}-texto`} className={rowMeta}>{ADDITIONAL_TEXT}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className={optionalTag}>{hasData && !open ? "Con datos" : "Opcional"}</span>
            <ChevronDownIcon
              aria-hidden="true"
              className={cn("size-4.5 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")}
            />
          </span>
        </button>
      </h3>
      <div id={panelId} hidden={!open} className={cn(open && "mt-6 flex flex-col gap-6")}>
        {open ? (
          <>
            <FieldGrid>
              <Field
                id={personalId("birthDate")}
                label="Fecha de nacimiento"
                required={false}
                error={personalErrors.birthDate}
                hint={isReviewed ? minorHint(isAdult) : null}
              >
                <DateControl
                  {...controlA11y(personalId("birthDate"), { error: personalErrors.birthDate, hint: isReviewed })}
                  type="date"
                  autoComplete="off"
                  value={values.birthDate}
                  onChange={(event) => {
                    set({ birthDate: event.target.value });
                    onClearError("personal", "birthDate");
                  }}
                />
              </Field>
              <PhoneField
                name="phone"
                label="Celular de la deportista"
                form={{
                  values: { phone: values.phone },
                  errors: personalErrors,
                  idOf: personalId,
                  onChange: (field, value) => {
                    set({ [field]: value });
                    onClearError("personal", field);
                  },
                }}
              />
            </FieldGrid>
            <GroupSection {...section("home")} added={home !== null}>
              {home ? <HomeFields {...form("home", home)} /> : null}
            </GroupSection>
            {isAdult ? null : (
              <GroupSection {...section("guardian")} added={guardian !== null}>
                {guardian ? <GuardianStepFields {...form("guardian", guardian)} /> : null}
              </GroupSection>
            )}
            <GroupSection {...section("emergency")} added={emergency !== null}>
              {emergency ? <EmergencyStepFields {...form("emergency", emergency)} /> : null}
            </GroupSection>
            <p className={cn(note, "m-0")}>{ADDITIONAL_NOTE}</p>
          </>
        ) : null}
      </div>
    </section>
  );
}
