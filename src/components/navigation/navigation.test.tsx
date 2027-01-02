import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ pending: false, push: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
  useLinkStatus: () => ({ pending: mocks.pending }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));

import { isNavigating, startNavigation } from "@/lib/navigation/pending";

import AppLink from "./app-link";
import { NavigationProgress } from "./navigation-progress";
import { useNavigate } from "./use-navigate";

const bar = () => document.querySelector(".lp-progress");

describe("the answer to a tap", () => {
  beforeEach(() => {
    mocks.pending = false;
  });

  it("marks the link and the page while its screen is on the way", () => {
    const view = (
      <>
        <NavigationProgress />
        <AppLink href="/admin/pagos">Pagos</AppLink>
      </>
    );
    const { rerender } = render(view);
    const link = screen.getByRole("link", { name: "Pagos" });
    expect(link.querySelector("[data-pending]")).toBeNull();
    expect(bar()).not.toHaveAttribute("data-busy");

    mocks.pending = true;
    rerender(<>{view}</>);
    expect(document.querySelector("a > [data-pending]")).not.toBeNull();
    expect(screen.getByText("Cargando")).toHaveAttribute("aria-live", "polite");
    expect(bar()).toHaveAttribute("data-busy");
    // Its name is the same: what it adds is hidden.
    expect(screen.getByRole("link", { name: "Pagos" })).toBeInTheDocument();
  });

  it("stops when the link is no longer there", () => {
    mocks.pending = true;
    const { unmount } = render(<AppLink href="/admin/pagos">Pagos</AppLink>);
    expect(isNavigating()).toBe(true);
    unmount();
    expect(isNavigating()).toBe(false);
  });

  it("waits for the last of several, and each one ends once", () => {
    const first = startNavigation();
    const second = startNavigation();
    first();
    first();
    expect(isNavigating()).toBe(true);
    second();
    expect(isNavigating()).toBe(false);
  });

  it("opens a screen from something that is not a link", async () => {
    function Month() {
      const { push } = useNavigate();
      return <button onClick={() => push("/admin/pagos?mes=2027-01")}>Enero</button>;
    }
    render(<Month />);
    await act(async () => fireEvent.click(screen.getByRole("button")));
    expect(mocks.push).toHaveBeenCalledWith("/admin/pagos?mes=2027-01");
    expect(isNavigating()).toBe(false);
  });
});
