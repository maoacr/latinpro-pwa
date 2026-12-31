import { z } from "zod";

import {
  type InactivateFormValues,
  type ProfileFieldErrors,
  parseInactivateForm,
  profileFieldErrors,
} from "@/lib/athletes/profile-schema";
import { UUID } from "@/lib/athletes/schema";
import type { StatusReasonKind } from "@/lib/athletes/status-reasons";
import type { ChangeResult } from "@/lib/hours/hours";

import { coachPath } from "./schema";

/*
 * A coach who leaves (ADR-0036, L56, L80), shared by the screens and the server:
 *
 * - "Dar de baja": a reason of the same list as the athletes and, for each of her groups,
 *   the coach who takes it. Her history stays and she can be brought back.
 * - "Eliminar": only for an account without history or groups.
 */

export const retireCoachPath = (id: string) => `${coachPath(id)}/baja`;
export const reactivateCoachPath = (id: string) => `${coachPath(id)}/reactivar`;

/** The new coach of each of her groups, by group. */
export type Replacements = Record<string, string>;
export type RetireCoachValues = InactivateFormValues & { replacements: Replacements };

export type RetireCoachInput = {
  reasonKind: StatusReasonKind;
  reason: string | null;
  groups: Array<{ groupId: string; coachId: string }>;
};

export const REPLACEMENT_REQUIRED = "Elige quién sigue con este grupo.";

const replacementsSchema = z.record(z.string().regex(UUID), z.string());

export type RetireCoachErrors = {
  /** reasonKind and reasonText. */
  reason: ProfileFieldErrors;
  /** By group. */
  replacements: ProfileFieldErrors;
};

/** `groupIds`: the groups that need a new coach. The database checks them again. */
export function parseRetireCoach(
  values: RetireCoachValues,
  groupIds: readonly string[],
): { success: true; data: RetireCoachInput } | { success: false; errors: RetireCoachErrors } {
  const reason = parseInactivateForm(values);
  const chosen = replacementsSchema.safeParse(values.replacements);
  const replacements = chosen.success ? chosen.data : {};
  const missing = groupIds.filter((id) => !UUID.test(replacements[id] ?? ""));

  if (!reason.success || missing.length) {
    return {
      success: false,
      errors: {
        reason: reason.success ? {} : profileFieldErrors(reason.error),
        replacements: Object.fromEntries(missing.map((id) => [id, REPLACEMENT_REQUIRED])),
      },
    };
  }
  return {
    success: true,
    data: { ...reason.data, groups: groupIds.map((groupId) => ({ groupId, coachId: replacements[groupId] })) },
  };
}

/** Why an account cannot be deleted. */
export type DeletionBlock = "history" | "groups";

export type DeleteCoachResult = { status: "deleted" | "not-found" | "forbidden" | "error" | DeletionBlock };
export type DeleteCoachAction = () => Promise<DeleteCoachResult>;
export type ReactivateCoachAction = () => Promise<ChangeResult>;
