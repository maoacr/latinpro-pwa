"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import {
  BusyButton,
  ErrorSummary,
  Field,
  FieldGrid,
  FormActions,
  SelectControl,
  ServerAlert,
} from "@/components/admin/athletes/form-parts";
import {
  fieldControl,
  fieldLabel,
  pageTitle,
  secondaryButton,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { Switch } from "@/components/ui/switch";
import type { PackageDetail } from "@/lib/catalog/packages";
import {
  PACKAGES_PATH,
  PACKAGE_MESSAGES,
  type PackageFormValues,
  packageFieldErrors,
  parsePackageForm,
} from "@/lib/catalog/packages-schema";
import {
  type DisciplineOption,
  LEVELS,
  MODALITIES,
  MODALITY_LABEL,
  asksModality,
  changeScope,
  levelName,
} from "@/lib/training/scope";

/*
 * "Admin · movil|tablet|escritorio · paquete editar" (S12), used for both creating and
 * editing: the designed fields with their inline errors, "Guardar" and "Cancelar".
 *
 * The designed "Modalidad" select holds the discipline; ADR-0009 needs all three, so
 * the form asks for Disciplina, Modalidad and Nivel. The level select only exists for
 * competitive packages, because a recreational one has no level to pick, and Porras has
 * neither (L65).
 *
 * Validation runs here with the same schema as the server, so the admin sees her
 * mistakes without a round trip; the server stays the source of truth.
 */

export const NEW_TITLE = "Nuevo paquete";
export const EDIT_TITLE = "Editar paquete";
export const ACTIVE_LABEL = "Activo";
export const ACTIVE_HINT = "Las deportistas solo ven los paquetes activos al elegir su plan.";
export const SERVER_ERROR = "No pudimos guardar el paquete. Inténtalo de nuevo.";

type Field = keyof PackageFormValues;

export type SavePackageActionResult =
  | { status: "saved" }
  | { status: "invalid"; fieldErrors: Partial<Record<Field, string>> }
  | { status: "error"; message?: string };

export type SavePackageAction = (values: PackageFormValues) => Promise<SavePackageActionResult>;

const FIELD_ORDER: Field[] = [
  "name",
  "disciplineId",
  "modality",
  "level",
  "classesPerMonth",
  "priceCop",
];

const FIELD_LABEL: Record<Field, string> = {
  name: "Nombre del paquete",
  disciplineId: "Disciplina",
  modality: "Modalidad",
  level: "Nivel",
  classesPerMonth: "Clases por mes",
  priceCop: "Precio en COP",
  active: ACTIVE_LABEL,
};

function initialValues(pkg: PackageDetail | null): PackageFormValues {
  return {
    name: pkg?.name ?? "",
    disciplineId: pkg?.disciplineId ?? "",
    modality: pkg?.modality ?? "",
    level: String(pkg?.level ?? ""),
    classesPerMonth: pkg ? String(pkg.classesPerMonth) : "",
    priceCop: pkg ? String(pkg.priceCop) : "",
    active: pkg?.active ?? true,
  };
}

export function PackageForm({
  pkg,
  disciplines,
  action,
}: {
  /** The package being edited, or null when creating one. */
  pkg: PackageDetail | null;
  disciplines: DisciplineOption[];
  action: SavePackageAction;
}) {
  const [values, setValues] = useState<PackageFormValues>(() => initialValues(pkg));
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [submits, setSubmits] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const router = useRouter();
  const baseId = useId();
  const idOf = (field: Field) => `${baseId}-${field}`;
  const competitive = values.modality === "competitive";

  function update<K extends Field>(field: K, value: PackageFormValues[K]) {
    setValues((current) => {
      if (field === "disciplineId" || field === "modality") {
        return changeScope(current, field, String(value), disciplines);
      }
      return { ...current, [field]: value };
    });
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setServerError(null);

    const parsed = parsePackageForm(values);
    if (!parsed.success) {
      setErrors(packageFieldErrors(parsed.error));
      setSubmits((count) => count + 1);
      return;
    }
    setErrors({});

    setPending(true);
    let result: SavePackageActionResult;
    try {
      result = await action(values);
    } catch {
      result = { status: "error" };
    }

    if (result.status === "invalid") {
      setPending(false);
      setErrors(result.fieldErrors);
      setSubmits((count) => count + 1);
      return;
    }
    if (result.status === "error") {
      setPending(false);
      setServerError(result.message ?? SERVER_ERROR);
      return;
    }

    // Navigating here instead of redirecting from the action keeps the redirect out of
    // the try/catch above, which would swallow it.
    router.push(PACKAGES_PATH);
    // Next keeps visited routes alive (Activity), so this form's state survives the
    // navigation: without a reset, "Nuevo paquete" reopens with the previous values
    // and a busy "Guardar" that never ends. A new package always starts empty.
    setPending(false);
    setSubmits(0);
    if (pkg === null) setValues(initialValues(null));
  }

  const summaryItems = FIELD_ORDER.filter((field) => errors[field]).map((field) => ({
    href: `#${idOf(field)}`,
    text: `${FIELD_LABEL[field]}: ${errors[field]}`,
  }));

  const describedBy = (field: Field) => (errors[field] ? `${idOf(field)}-error` : undefined);

  return (
    <form noValidate onSubmit={handleSubmit} className={cn(sectionCard, "flex flex-col gap-6")}>
      <h2 className={cn(pageTitle, "text-[1.5rem] md:text-[1.75rem]")}>
        {pkg ? EDIT_TITLE : NEW_TITLE}
      </h2>

      <ErrorSummary id={`${baseId}-summary`} items={summaryItems} version={submits} />
      <ServerAlert message={serverError} />

      <FieldGrid>
        <Field id={idOf("name")} label={FIELD_LABEL.name} required error={errors.name}>
          <input
            id={idOf("name")}
            name="name"
            type="text"
            maxLength={80}
            autoComplete="off"
            value={values.name}
            onChange={(event) => update("name", event.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy("name")}
            className={fieldControl}
          />
        </Field>

        <Field id={idOf("disciplineId")} label={FIELD_LABEL.disciplineId} required error={errors.disciplineId}>
          <SelectControl
            id={idOf("disciplineId")}
            name="disciplineId"
            value={values.disciplineId}
            onChange={(event) => update("disciplineId", event.target.value)}
            aria-invalid={errors.disciplineId ? true : undefined}
            aria-describedby={describedBy("disciplineId")}
          >
            <option value="">Elige la disciplina</option>
            {disciplines.map((discipline) => (
              <option key={discipline.id} value={discipline.id}>
                {discipline.name}
              </option>
            ))}
          </SelectControl>
        </Field>

        {asksModality(disciplines, values.disciplineId) ? (
        <Field id={idOf("modality")} label={FIELD_LABEL.modality} required error={errors.modality}>
          <SelectControl
            id={idOf("modality")}
            name="modality"
            value={values.modality}
            onChange={(event) => update("modality", event.target.value)}
            aria-invalid={errors.modality ? true : undefined}
            aria-describedby={describedBy("modality")}
          >
            <option value="">Elige la modalidad</option>
            {MODALITIES.map((modality) => (
              <option key={modality} value={modality}>
                {MODALITY_LABEL[modality]}
              </option>
            ))}
          </SelectControl>
        </Field>
        ) : null}

        {competitive ? (
          <Field id={idOf("level")} label={FIELD_LABEL.level} required error={errors.level}>
            <SelectControl
              id={idOf("level")}
              name="level"
              value={values.level}
              onChange={(event) => update("level", event.target.value)}
              aria-invalid={errors.level ? true : undefined}
              aria-describedby={describedBy("level")}
            >
              <option value="">Elige el nivel</option>
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {levelName(level)}
                </option>
              ))}
            </SelectControl>
          </Field>
        ) : null}

        <Field
          id={idOf("classesPerMonth")}
          label={FIELD_LABEL.classesPerMonth}
          required
          error={errors.classesPerMonth}
        >
          <input
            id={idOf("classesPerMonth")}
            name="classesPerMonth"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={values.classesPerMonth}
            onChange={(event) => update("classesPerMonth", event.target.value)}
            aria-invalid={errors.classesPerMonth ? true : undefined}
            aria-describedby={describedBy("classesPerMonth")}
            className={fieldControl}
          />
        </Field>

        <Field id={idOf("priceCop")} label={FIELD_LABEL.priceCop} required error={errors.priceCop}>
          <input
            id={idOf("priceCop")}
            name="priceCop"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={values.priceCop}
            onChange={(event) => update("priceCop", event.target.value)}
            aria-invalid={errors.priceCop ? true : undefined}
            aria-describedby={describedBy("priceCop")}
            className={fieldControl}
          />
        </Field>
      </FieldGrid>

      <div className="flex items-center justify-between gap-4">
        <span className="flex flex-col gap-1">
          <label htmlFor={idOf("active")} className={fieldLabel}>
            {ACTIVE_LABEL}
          </label>
          <span id={`${idOf("active")}-hint`} className="text-xs leading-[1.4] text-muted-foreground">
            {ACTIVE_HINT}
          </span>
        </span>
        <Switch
          id={idOf("active")}
          checked={values.active}
          onCheckedChange={(checked) => update("active", checked)}
          aria-describedby={`${idOf("active")}-hint`}
        />
      </div>

      <FormActions>
        <BusyButton pending={pending}>Guardar</BusyButton>
        <Link href={PACKAGES_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
    </form>
  );
}

export { PACKAGE_MESSAGES };
