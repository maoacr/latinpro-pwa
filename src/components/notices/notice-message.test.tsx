import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { NoticeItem } from "@/lib/notices/data";

import { BELL_ID, NoticeBell } from "./notice-bell";
import { NoticeMessage } from "./notice-message";

vi.mock("./use-live-screen", () => ({ useLiveScreen: vi.fn() }));
vi.mock("@/app/notificaciones/actions", () => ({}));
const pathname = vi.hoisted(() => ({ current: "/deportista" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

const CENTER = "/deportista/notificaciones";
const paid: NoticeItem = {
  id: "2",
  title: "Pago confirmado",
  detail: "La academia confirmó tu pago de enero",
  href: "#pago",
  createdAt: "2027-01-02T10:00:00+00:00",
  unread: true,
};
const moved: NoticeItem = { ...paid, id: "1", title: "Clase movida", detail: "Martes", createdAt: "2027-01-01T10:00:00+00:00" };

const markRead = vi.fn(async () => ({ status: "saved" as const }));
const view = (news: NoticeItem[], userId = "sofia") => (
  <>
    <NoticeBell href={CENTER} unread={news.length} />
    <NoticeMessage userId={userId} mark="" news={news} centerHref={CENTER} markReadAction={markRead} />
  </>
);
const message = () => screen.queryByRole("region", { name: "Aviso nuevo" });
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));

beforeEach(() => {
  localStorage.clear();
  pathname.current = "/deportista";
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("NoticeMessage", () => {
  it("arrives with the screen open: it is shown and said, and the focus stays where it was", () => {
    const { rerender } = render(view([]));
    expect(message()).toBeNull();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    screen.getByRole("link", { name: "Notificaciones" }).focus();

    rerender(view([paid]));
    expect(message()).toHaveTextContent("Pago confirmado");
    expect(message()).toHaveTextContent("La academia confirmó tu pago de enero");
    expect(screen.getByRole("status")).toHaveTextContent("Pago confirmado. La academia confirmó tu pago de enero");
    expect(document.activeElement).toHaveAttribute("id", BELL_ID);
  });

  it("does not go away by itself", () => {
    vi.useFakeTimers();
    render(view([paid]));
    act(() => void vi.advanceTimersByTime(60 * 60 * 1000));
    expect(message()).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("put away, it is read, does not come back on this device and the focus goes to the bell", async () => {
    const { unmount } = render(view([paid]));
    await click(screen.getByRole("button", { name: "Cerrar el aviso: Pago confirmado" }));
    expect(message()).toBeNull();
    expect(markRead).toHaveBeenCalledWith(["2"]);
    expect(document.activeElement).toHaveAttribute("id", BELL_ID);
    unmount();
    render(view([paid]));
    expect(message()).toBeNull();
  });

  it("opens the screen that has the rest", async () => {
    render(view([paid]));
    const link = within(message()!).getByRole("link", { name: "Ver detalle" });
    expect(link).toHaveAttribute("href", "#pago");
    await click(link);
    expect(markRead).toHaveBeenCalledWith(["2"]);
    expect(message()).toBeNull();
  });

  it("with several, shows the last one and the way to all; putting it away leaves the others unread", async () => {
    const { rerender } = render(view([paid, moved]));
    expect(message()).toHaveTextContent("Pago confirmado");
    expect(within(message()!).getByRole("link", { name: "Ver todas" })).toHaveAttribute("href", CENTER);
    await click(screen.getByRole("button", { name: /Cerrar el aviso/ }));
    expect(markRead).toHaveBeenCalledExactlyOnceWith(["2"]);
    rerender(view([moved]));
    expect(message()).toBeNull();
  });

  it("in the center only says it, and does not repeat it when she leaves", () => {
    pathname.current = CENTER;
    const { rerender } = render(view([paid]));
    expect(message()).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Pago confirmado");
    pathname.current = "/deportista";
    rerender(view([paid]));
    expect(message()).toBeNull();
  });

  it("of somebody else on the same phone is still news", async () => {
    const { rerender } = render(view([paid]));
    await click(screen.getByRole("button", { name: /Cerrar el aviso/ }));
    rerender(view([{ ...paid, id: "9" }], "laura"));
    expect(message()).toBeInTheDocument();
  });
});
