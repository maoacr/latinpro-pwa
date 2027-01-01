import { z } from "zod";

import { ADULT_DOC_TYPES } from "@/lib/accounts/doc-types";
import { type IdentityFormValues, identityShape } from "@/lib/accounts/identity-schema";

/*
 * "Nueva cuenta de admin" (ADR-0006, ADR-0036, L97), shared by the form and the server: the
 * identity of every account the academy creates, always of an adult.
 */

const adminSchema = z.object(identityShape(ADULT_DOC_TYPES));

export function parseAdminForm(values: unknown) {
  return adminSchema.safeParse(values);
}

/** Outcome of the create action, shaped to what the form renders. */
export type CreateAdminResult =
  | { status: "created"; username: string }
  | { status: "invalid"; fieldErrors: Partial<Record<keyof IdentityFormValues, string>> }
  | { status: "duplicate" }
  | { status: "forbidden" }
  | { status: "error" };

export type CreateAdminAction = (values: IdentityFormValues) => Promise<CreateAdminResult>;
