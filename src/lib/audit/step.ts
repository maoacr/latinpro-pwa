import { z } from "zod";

/*
 * What public.audit_entries() answers (ADR-0036, L99): the steps of a page, each with the rows of
 * the log it is made of, and the names of everybody and everything they mention.
 */

const fieldsSchema = z.record(z.string(), z.unknown());
export type Fields = z.output<typeof fieldsSchema>;

const changeSchema = z.object({
  action: z.string(),
  entity: z.string(),
  entityId: z.string().nullable(),
  details: fieldsSchema,
});
/** One row of the log. */
export type AuditChange = z.output<typeof changeSchema>;

const stepSchema = z.object({
  id: z.number(),
  at: z.string(),
  actorId: z.string().nullable(),
  theme: z.string(),
  changes: z.array(changeSchema).min(1),
});
export type AuditStep = z.output<typeof stepSchema>;

export const auditPageSchema = z.object({
  entries: z.array(stepSchema),
  names: z.record(z.string(), z.string()),
  withoutLevels: z.array(z.string()),
});
export type AuditPage = z.output<typeof auditPageSchema>;

const asFields = (value: unknown): Fields | null => fieldsSchema.safeParse(value).data ?? null;

/** The row before and after the change; null on the side that does not exist. */
export const before = (change: AuditChange) => asFields(change.details.old);
export const after = (change: AuditChange) => asFields(change.details.new);
/** The row as it ended, or as it was when it was deleted. */
export const row = (change: AuditChange): Fields => after(change) ?? before(change) ?? change.details;
