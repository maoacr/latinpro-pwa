import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

import type { AttendanceClass, ClassAthlete } from "@/lib/attendance/classes";
import { COACH_ATTENDANCE_PATH } from "@/lib/attendance/classes";
import type { Mark, MarkResult, SyncRequest } from "@/lib/attendance/marks";
import { type MarkQueue, createMemoryQueue } from "@/lib/attendance/queue";
import type { SendMarks } from "@/lib/attendance/sync";

import { AttendanceSyncProvider } from "./sync-provider";

/* Classes, server and render helpers shared by the attendance tests. */

export const TODAY = "2026-12-30"; // Wednesday
export const USER = "11111111-1111-4111-8111-111111111111";
export const GROUP = "22222222-2222-4222-8222-222222222222";
export const SOFIA = "33333333-3333-4333-8333-333333333333";
export const MATEO = "44444444-4444-4444-8444-444444444444";

export const athlete = (id: string, name: string, change: Partial<ClassAthlete> = {}): ClassAthlete => ({
  id,
  name,
  status: null,
  markedAt: null,
  markedBy: null,
  ...change,
});

export const makeClass = (change: Partial<AttendanceClass> = {}): AttendanceClass => ({
  groupId: GROUP,
  groupName: "Nivel 2 tarde",
  discipline: "Gimnasia artística",
  hasLevels: true,
  modality: "competitive",
  level: 2,
  coachId: USER,
  coachName: "Laura Pérez",
  date: TODAY,
  startsAt: "16:00",
  endsAt: "18:00",
  athletes: [athlete(SOFIA, "Sofía Ramírez"), athlete(MATEO, "Mateo Gómez")],
  ...change,
});

/** A server that takes every mark, or answers what `answer` says. */
export function makeServer(answer?: (mark: Mark) => MarkResult) {
  const requests: SyncRequest[] = [];
  const send: SendMarks = async (request) => {
    requests.push(request);
    return request.marks.map(
      (mark) =>
        answer?.(mark) ?? {
          id: mark.id,
          outcome: "applied",
          final: { status: mark.status, markedAt: request.sentAt, markedBy: "Laura Pérez" },
        },
    );
  };
  return { requests, send, marks: () => requests.flatMap((request) => request.marks) };
}

export async function renderWithSync(
  ui: ReactNode,
  { send = makeServer().send, queue = createMemoryQueue() }: { send?: SendMarks; queue?: MarkQueue } = {},
) {
  const view = render(
    <AttendanceSyncProvider keptPath={COACH_ATTENDANCE_PATH} queue={queue} send={send}>
      {ui}
    </AttendanceSyncProvider>,
  );
  await settle();
  return { ...view, queue };
}

/** Lets the timers of an effect and the answers of the server go through. */
export const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 5))));

export async function press(name: string | RegExp, role: "button" | "link" = "button") {
  await act(async () => void fireEvent.click(screen.getByRole(role, { name })));
  await settle();
}

export function goTo(address: string) {
  window.history.replaceState(null, "", address);
}
