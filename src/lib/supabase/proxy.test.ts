import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { updateSession } from "./proxy";

describe("updateSession", () => {
  it.each(["/deportista", "/bienvenida/datos"])("%s: the browser never keeps where the gate sent her", async (path) => {
    // The back button reads what the browser kept. Two redirects from different moments of her
    // first login, "/deportista" to a step and that step to "/deportista", never end (L101).
    const response = await updateSession(new NextRequest(`http://localhost${path}`));
    expect(response.headers.get("location")).toBe("http://localhost/login");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
