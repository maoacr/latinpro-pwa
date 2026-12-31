import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Activity } from "react";
import { describe, expect, it, vi } from "vitest";

import { LoginForm } from "@/components/auth/login-form";
import type { LoginResult } from "@/components/auth/login-schema";
import { alertsSeen, redirectingAction } from "@/lib/actions/test-support";

const WHATSAPP = "https://wa.me/573232940600";

function setup(action = vi.fn(async (): Promise<LoginResult> => ({ status: "ok" }))) {
  render(<LoginForm action={action} />);
  const username = screen.getByLabelText("Usuario");
  const password = screen.getByLabelText("Contraseña");
  const submit = screen.getByRole("button", { name: "Ingresar" });
  return { action, username, password, submit };
}

function fill(username: HTMLElement, password: HTMLElement) {
  fireEvent.change(username, { target: { value: "mariagomezp" } });
  fireEvent.change(password, { target: { value: "1234567890" } });
}

describe("LoginForm (S10)", () => {
  it("labels the fields with the design placeholders and the right autocomplete and typing attributes", () => {
    const { username, password, submit } = setup();

    expect(username).toHaveAttribute("name", "username");
    expect(username).toHaveAttribute("type", "text");
    expect(username).toHaveAttribute("autocomplete", "username");
    expect(username).toHaveAttribute("autocapitalize", "none");
    expect(username).toHaveAttribute("autocorrect", "off");
    expect(username).toHaveAttribute("spellcheck", "false");
    expect(username).toHaveAttribute("placeholder", "Tu usuario");

    expect(password).toHaveAttribute("name", "password");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(password).toHaveAttribute("placeholder", "Tu contraseña");

    expect(submit).toHaveAttribute("type", "submit");
    expect(submit).toBeEnabled();
  });

  it("never posts the credentials in the URL before hydration", () => {
    const { username } = setup();
    expect(username.closest("form")).toHaveAttribute("method", "post");
  });

  it("sends '¿Olvidaste tu contraseña?' to the academy WhatsApp and offers no sign-up", () => {
    setup();
    const forgot = screen.getByRole("link", { name: /¿Olvidaste tu contraseña\?/ });
    expect(forgot).toHaveAttribute("href", WHATSAPP);
    expect(forgot).toHaveAttribute("target", "_blank");
    expect(forgot).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(
      screen.queryByRole("link", { name: /regist|crear cuenta/i }),
    ).toBeNull();
    expect(screen.queryByLabelText(/correo/i)).toBeNull();
  });

  it("shows required-field messages inline and does not call the action", async () => {
    const { action, username, password, submit } = setup();

    fireEvent.click(submit);

    const userError = await screen.findByText("Escribe tu usuario.");
    const passError = screen.getByText("Escribe tu contraseña.");
    expect(userError).toHaveClass("text-destructive-text");
    expect(passError).toHaveClass("text-destructive-text");

    expect(username).toHaveAttribute("aria-invalid", "true");
    expect(username).toHaveAttribute("aria-describedby", userError.id);
    expect(password).toHaveAttribute("aria-invalid", "true");
    expect(password).toHaveAttribute("aria-describedby", passError.id);
    expect(username).toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("treats whitespace-only values as empty and clears an error once fixed", async () => {
    const { action, username, password, submit } = setup();

    fireEvent.change(username, { target: { value: "   " } });
    fireEvent.change(password, { target: { value: "1234567890" } });
    fireEvent.click(submit);

    expect(await screen.findByText("Escribe tu usuario.")).toBeVisible();
    expect(screen.queryByText("Escribe tu contraseña.")).toBeNull();
    expect(password).not.toHaveAttribute("aria-invalid");
    expect(username).toHaveFocus();
    expect(action).not.toHaveBeenCalled();

    fireEvent.change(username, { target: { value: "mariagomezp" } });
    expect(screen.queryByText("Escribe tu usuario.")).toBeNull();
    expect(username).not.toHaveAttribute("aria-invalid");
  });

  it("focuses the password when only the password is missing", async () => {
    const { username, password, submit } = setup();

    fireEvent.change(username, { target: { value: "mariagomezp" } });
    fireEvent.click(submit);

    expect(await screen.findByText("Escribe tu contraseña.")).toBeVisible();
    expect(password).toHaveFocus();
  });

  it("toggles password visibility with the design 'Ver' button (aria-pressed)", () => {
    const { password } = setup();

    const toggle = screen.getByRole("button", { name: /contraseña/ });
    expect(toggle).toHaveTextContent("Ver");
    expect(toggle).toHaveAccessibleName("Ver contraseña");
    expect(toggle).toHaveAttribute("type", "button");
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(toggle);
    expect(password).toHaveAttribute("type", "text");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveAccessibleName("Ver contraseña");

    fireEvent.click(toggle);
    expect(password).toHaveAttribute("type", "password");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
  });

  it("sends the trimmed username and password to the action", async () => {
    const { action, username, password, submit } = setup();

    fireEvent.change(username, { target: { value: "  mariagomezp " } });
    fireEvent.change(password, { target: { value: " 1234567890 " } });
    fireEvent.click(submit);

    await waitFor(() =>
      expect(action).toHaveBeenCalledWith({
        username: "mariagomezp",
        password: "1234567890",
      }),
    );
  });

  it("disables the button and marks it busy while the action is pending", async () => {
    let resolve!: (value: LoginResult) => void;
    const action = vi.fn(
      () => new Promise<LoginResult>((r) => (resolve = r)),
    );
    const { username, password, submit } = setup(action);

    fill(username, password);
    fireEvent.click(submit);

    await waitFor(() => expect(submit).toBeDisabled());
    expect(submit).toHaveAttribute("aria-busy", "true");
    expect(submit).toHaveAccessibleName("Ingresar");

    await act(async () => resolve({ status: "invalid" }));
    await waitFor(() => expect(submit).toBeEnabled());
    expect(submit).not.toHaveAttribute("aria-busy");
  });

  it.each<[string, LoginResult, string]>([
    ["invalid", { status: "invalid" }, "Usuario o contraseña incorrectos."],
    [
      "locked",
      { status: "locked", minutes: 15 },
      "Demasiados intentos. Intenta de nuevo en 15 minutos.",
    ],
    [
      "unavailable",
      { status: "unavailable" },
      "No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.",
    ],
    [
      "inactive",
      { status: "inactive" },
      "Tu cuenta no está activa. Escríbenos por WhatsApp.",
    ],
  ])("maps %s to an alert that receives focus", async (_s, result, message) => {
    const { username, password, submit } = setup(vi.fn(async () => result));

    fill(username, password);
    fireEvent.click(submit);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(message);
    expect(alert).toHaveAttribute("data-variant", "destructive");
    await waitFor(() => expect(alert).toHaveFocus());
  });

  it("shows the unavailable message when the action throws", async () => {
    const { username, password, submit } = setup(
      vi.fn(async () => {
        throw new Error("network");
      }),
    );

    fill(username, password);
    fireEvent.click(submit);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.",
    );
  });

  it("a correct login never shows an alert and stays busy until the next screen", async () => {
    const { username, password, submit } = setup(vi.fn(redirectingAction));
    const seen = alertsSeen();

    fill(username, password);
    await act(async () => fireEvent.click(submit));

    expect(seen()).toEqual([]);
    expect(submit).toBeDisabled();
    expect(submit).toHaveAttribute("aria-busy", "true");
  });

  it("after signing out it opens ready to use and without the credentials of before", async () => {
    // Next keeps visited routes alive, hidden with Activity.
    const screenOf = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <LoginForm action={redirectingAction} />
      </Activity>
    );
    const { rerender } = render(screenOf("visible"));
    fill(screen.getByLabelText("Usuario"), screen.getByLabelText("Contraseña"));
    fireEvent.click(screen.getByRole("button", { name: "Ver contraseña" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ingresar" })));

    rerender(screenOf("hidden"));
    rerender(screenOf("visible"));

    expect(screen.getByRole("button", { name: "Ingresar" })).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Usuario")).toHaveValue("");
    expect(screen.getByLabelText("Contraseña")).toHaveValue("");
    expect(screen.getByLabelText("Contraseña")).toHaveAttribute("type", "password");
  });

  it("clears a previous alert on a new attempt and shows none after success", async () => {
    const action = vi
      .fn<() => Promise<LoginResult>>()
      .mockResolvedValueOnce({ status: "invalid" })
      .mockResolvedValueOnce({ status: "ok" });
    const { username, password, submit } = setup(action);

    fill(username, password);
    fireEvent.click(submit);
    expect(await screen.findByRole("alert")).toBeVisible();

    fireEvent.click(submit);
    await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(submit).toBeEnabled());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
