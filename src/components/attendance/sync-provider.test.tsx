import { act } from "@testing-library/react";
import { Suspense } from "react";
import { hydrateRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { COACH_ATTENDANCE_PATH } from "@/lib/attendance/classes";
import { createMemoryQueue } from "@/lib/attendance/queue";

import { AttendanceSyncProvider } from "./sync-provider";
import { makeServer, settle } from "./testing";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("AttendanceSyncProvider", () => {
  it("does not make React render again a page that is still arriving from the server", async () => {
    // A boundary the server has not finished, as in the streamed HTML of Next.js. When what
    // is above it changes, React gives up on that HTML and draws the page a second time.
    vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const container = document.createElement("div");
    container.innerHTML = '<main><!--$?--><template id="B:0"></template><p>Cargando</p><!--/$--></main>';
    document.body.append(container);
    const Page = () => <p>Pagos</p>;
    const root = await act(async () =>
      hydrateRoot(
        container,
        <AttendanceSyncProvider keptPath={COACH_ATTENDANCE_PATH} queue={createMemoryQueue()} send={makeServer().send}>
          <main>
            <Suspense fallback={<p>Cargando</p>}>
              <Page />
            </Suspense>
          </main>
        </AttendanceSyncProvider>,
      ),
    );
    await settle();
    expect(container).toHaveTextContent(/^Cargando$/);
    act(() => root.unmount());
  });
});
