import { describe, expect, it } from "vitest";

import {
  ROLE_HOME,
  SESSION_EXPIRED_PATH,
  areaRoleForPath,
  homeForRole,
  isPrivatePath,
} from "./roles";

describe("role home routes (S4)", () => {
  it("maps each role to its home route", () => {
    expect(ROLE_HOME).toEqual({
      admin: "/admin",
      coach: "/entrenador",
      athlete: "/deportista",
    });
    expect(homeForRole("admin")).toBe("/admin");
    expect(homeForRole("coach")).toBe("/entrenador");
    expect(homeForRole("athlete")).toBe("/deportista");
  });

  it("names the session expired page", () => {
    expect(SESSION_EXPIRED_PATH).toBe("/sesion-expirada");
  });
});

describe("areaRoleForPath", () => {
  it.each([
    ["/admin", "admin"],
    ["/admin/deportistas", "admin"],
    ["/entrenador", "coach"],
    ["/entrenador/asistencia", "coach"],
    ["/deportista", "athlete"],
    ["/deportista/pagos", "athlete"],
  ] as const)("%s belongs to %s", (path, role) => {
    expect(areaRoleForPath(path)).toBe(role);
    expect(isPrivatePath(path)).toBe(true);
  });

  it.each(["/", "/login", "/sesion-expirada", "/administrar", "/deportistas", "/robots.txt"])(
    "%s is public",
    (path) => {
      expect(areaRoleForPath(path)).toBeNull();
      expect(isPrivatePath(path)).toBe(false);
    },
  );
});
