import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SOFIA, USER, makeClass } from "@/components/attendance/testing";
import { newMark } from "@/lib/attendance/marks";

const mocks = vi.hoisted(() => ({ user: null as { id: string } | null, saveMarks: vi.fn(), loadLog: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: mocks.user } }) } }),
}));
vi.mock("@/lib/attendance/data", () => ({ saveMarks: mocks.saveMarks, loadLog: mocks.loadLog }));

import { GET, POST } from "./route";

const body = {
  sentAt: "2026-12-30T21:10:00.000Z",
  marks: [newMark(makeClass(), { userId: USER, athleteId: SOFIA, status: "present" })],
};
const post = (content: unknown = body, type = "application/json") =>
  POST(
    new Request("http://localhost/api/asistencia", {
      method: "POST",
      headers: { "Content-Type": type },
      body: typeof content === "string" ? content : JSON.stringify(content),
    }) as NextRequest,
  );
const get = (query: string) =>
  GET({ nextUrl: new URL(`http://localhost/api/asistencia?${query}`) } as unknown as NextRequest);

describe("POST /api/asistencia", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = { id: USER };
    mocks.saveMarks.mockResolvedValue([{ id: body.marks[0].id, outcome: "retry" }]);
  });

  it("saves the marks as the signed-in user and is never cached", async () => {
    const response = await post();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ results: [{ id: body.marks[0].id, outcome: "retry" }] });
    expect(mocks.saveMarks).toHaveBeenCalledWith(expect.anything(), USER, body);
  });

  it("answers 401 without a session, so the device keeps its marks", async () => {
    mocks.user = null;
    expect((await post()).status).toBe(401);
    expect(mocks.saveMarks).not.toHaveBeenCalled();
  });

  it("refuses what a form of another site could send, and what is not a list of marks", async () => {
    expect((await post(body, "text/plain")).status).toBe(415);
    expect((await post("{")).status).toBe(400);
    expect((await post({ ...body, marks: [] })).status).toBe(400);
    expect((await post({ ...body, marks: [{ status: "late" }] })).status).toBe(400);
  });

  it("saves the others when it cannot read one, which stays on the device", async () => {
    const strange = { ...body.marks[0], id: "99999999-9999-4999-8999-999999999999", status: "late" };
    mocks.saveMarks.mockResolvedValue([]);
    const response = await post({ ...body, marks: [strange, ...body.marks] });
    expect(mocks.saveMarks).toHaveBeenCalledWith(expect.anything(), USER, body);
    expect(await response.json()).toEqual({ results: [{ id: strange.id, outcome: "retry" }] });
  });

  it("answers 500 when the database fails, without details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.saveMarks.mockRejectedValue(new Error("down"));
    const response = await post();
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("");
    log.mockRestore();
  });
});

describe("GET /api/asistencia", () => {
  it("reads the changes of one class", async () => {
    mocks.user = { id: USER };
    mocks.loadLog.mockResolvedValue([]);
    const ref = { groupId: makeClass().groupId, date: "2026-12-30", startsAt: "16:00" };
    expect((await get(String(new URLSearchParams(ref)))).status).toBe(200);
    expect(mocks.loadLog).toHaveBeenCalledWith(expect.anything(), ref);
    expect((await get("groupId=x")).status).toBe(400);
    mocks.loadLog.mockResolvedValue(null);
    expect((await get(String(new URLSearchParams(ref)))).status).toBe(403);
  });
});
