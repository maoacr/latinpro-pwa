import type { Audience } from "./document";

/*
 * The list of documents that the academy asks of its athletes, or of its coaches (ADR-0033, L88).
 * Only the admin changes it. One that is no longer asked is switched off, never deleted, so the
 * files already delivered keep their name.
 */

export type RequestedDocument = {
  id: string;
  name: string;
  active: boolean;
  /** Active people who delivered it, out of `people`. */
  delivered: number;
  people: number;
  /** Files in all, also of people who are out for a while. */
  files: number;
};

export type SaveRequestResult = {
  status: "saved" | "exists" | "switched-off" | "invalid" | "not-found" | "forbidden" | "error";
};
export type SaveRequestAction = (requestId: string | null, name: string) => Promise<SaveRequestResult>;

export type SwitchRequestResult = { status: "saved" | "not-found" | "forbidden" | "error" };
export type SwitchRequestAction = (requestId: string, active: boolean) => Promise<SwitchRequestResult>;

export type AudienceRequests = { audience: Audience; requests: readonly RequestedDocument[] };
