"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { athleteProfilePath } from "@/lib/athletes/filters";
import { type GroupFormValues, type ProfileActionResult, parseGroupForm } from "@/lib/athletes/profile-schema";
import type { GroupOption, TrainingScope } from "@/lib/groups/options";

import { BusyButton, ErrorSummary, FormActions, ServerAlert } from "./form-parts";
import { GroupField } from "./group-field";
import { note, secondaryButton, sectionCard } from "./styles";
import { useProfileForm } from "./use-profile-form";

/*
 * Assigns or changes the group of one enrollment (P5; ADR-0010, ADR-0037 L59), with the
 * pattern of "deportista cambiar nivel". She starts today: the first-month charge counts
 * the classes from the day she joined.
 */

export const GROUP_SAVED = "Grupo guardado";
export const GROUP_NOTE = "La deportista queda en este grupo desde hoy. Si ya tenía otro, sale de él.";

const FIELDS = [["groupId", "Grupo"]] as const;

export function AthleteGroupForm({
  athleteId,
  scope,
  groups,
  currentGroupId,
  action,
}: {
  athleteId: string;
  scope: TrainingScope;
  groups: readonly GroupOption[];
  /** Empty without a group. */
  currentGroupId: string;
  action: (values: GroupFormValues) => Promise<ProfileActionResult>;
}) {
  const router = useRouter();
  const profilePath = athleteProfilePath(athleteId, "plan");
  const [groupId, setGroupId] = useState(currentGroupId);
  const form = useProfileForm<GroupFormValues>({
    baseId: useId(),
    fields: FIELDS,
    parse: parseGroupForm,
    action,
    onSaved: () => {
      toast.success(GROUP_SAVED);
      router.push(profilePath);
    },
  });

  return (
    <form
      noValidate
      aria-label="Grupo"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit({ groupId });
      }}
      className="flex flex-col gap-section"
    >
      <ServerAlert message={form.serverError} />
      <ErrorSummary id={`${form.baseId}-summary`} items={form.summary} version={form.version} />
      <section className={sectionCard}>
        <GroupField
          id={form.idOf("groupId")}
          groups={groups}
          scope={scope}
          value={groupId}
          onChange={(value) => {
            setGroupId(value);
            form.clearError("groupId");
          }}
          required
          error={form.errors.groupId}
        />
      </section>

      <div role="note" className={note}>
        {GROUP_NOTE}
      </div>

      <FormActions>
        <BusyButton pending={form.pending}>Guardar grupo</BusyButton>
        <Link href={profilePath} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
    </form>
  );
}
