import { z } from "zod";

import { UUID } from "@/lib/athletes/schema";
import { ATTENDANCE_STATUSES } from "@/lib/attendance/classes";

import { CANCEL_REASON_MAX } from "./classes";

/* What the actions of the personalized classes accept; the database checks the rules. */

export const pickSchema = z.object({
  date: z.iso.date(),
  startsAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  overLimit: z.boolean().optional(),
});

/** Who gives a class; null for nobody. */
export const coachSchema = z.string().regex(UUID).nullable();

export const cancelReasonSchema = z
  .string()
  .trim()
  .min(1, { error: "Selecciona un motivo." })
  .max(CANCEL_REASON_MAX, { error: `Escribe máximo ${CANCEL_REASON_MAX} caracteres.` });

export const markSchema = z.enum(ATTENDANCE_STATUSES);
