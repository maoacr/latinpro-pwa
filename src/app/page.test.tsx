import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Home from "@/app/page";

const WHATSAPP = "https://wa.me/573232940600";

describe("landing page (S9)", () => {
  it("has exactly one h1: the hero headline", () => {
    render(<Home />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent(/^Cada uno tiene un propósito$/);
    expect(
      screen.getByText("Gimnasia artística y porrismo en Fusagasugá"),
    ).toBeVisible();
    expect(
      screen.getByText("¡Aprende, crece y supera tus propios límites!"),
    ).toBeVisible();
  });

  it("links every WhatsApp call to action to the academy number", () => {
    render(<Home />);
    for (const name of [
      /Escríbenos por WhatsApp/,
      /Escribir por WhatsApp/,
      /Consultar por WhatsApp/,
    ]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", WHATSAPP);
    }
  });

  it("offers a sticky quick-actions bar with WhatsApp and Ingresar (/login)", () => {
    render(<Home />);
    const bar = screen.getByRole("complementary", { name: "Acciones rápidas" });
    expect(
      within(bar).getByRole("link", { name: /Consultar por WhatsApp/ }),
    ).toHaveAttribute("href", WHATSAPP);
    expect(within(bar).getByRole("link", { name: "Ingresar" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("renders the programs, history and families sections as navbar anchors", () => {
    render(<Home />);
    const programas = screen.getByRole("region", { name: "Nuestros programas" });
    expect(programas).toHaveAttribute("id", "programas");
    expect(
      within(programas).getByText(/Ofrecemos formación recreativa y competitiva/),
    ).toBeInTheDocument();
    for (const name of ["Polimotor", "Gimnasia artística", "Porrismo"]) {
      expect(
        within(programas).getByRole("heading", { level: 3, name }),
      ).toBeInTheDocument();
    }
    expect(
      within(programas).getByText(/viga, suelo, barras asimétricas y salto/),
    ).toBeInTheDocument();

    const historia = screen.getByRole("region", {
      name: "Una academia que trasciende generaciones y construye historia",
    });
    expect(historia).toHaveAttribute("id", "historia");
    expect(
      within(historia).getByText(/Milena Díaz Rodríguez y José Luis Peñuela/),
    ).toBeInTheDocument();
    expect(
      within(historia).getByText(/Dálida Isabella y Jossimar/),
    ).toBeInTheDocument();

    const trayectoria = screen.getByRole("region", {
      name: "Trayectoria deportiva y competitiva",
    });
    expect(
      within(trayectoria).getByText(/niveles 1, 2, 3 y 4/),
    ).toBeInTheDocument();

    const proposito = screen.getByRole("region", { name: "Misión y visión" });
    for (const name of ["Misión", "Visión"]) {
      expect(
        within(proposito).getByRole("heading", { level: 3, name }),
      ).toBeInTheDocument();
    }

    const familias = screen.getByRole("region", {
      name: "Más que un deporte, una oportunidad para crecer",
    });
    expect(familias).toHaveAttribute("id", "familias");
    expect(
      within(familias).getByText("¡Cada uno tiene un propósito!"),
    ).toBeInTheDocument();
  });

  it("drops claims the new copy no longer makes", () => {
    render(<Home />);
    for (const text of [/USAG/, /Pedagogía UPN/, /Lima, Perú/, /5 o 6 años/]) {
      expect(screen.queryByText(text)).toBeNull();
    }
  });

  it("shows location, phone and social handles in the footer", () => {
    render(<Home />);
    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveTextContent("Fusagasugá, Cundinamarca · Desde 2017");
    expect(footer).toHaveTextContent("WhatsApp y teléfono: +57 3232940600");
    expect(footer).toHaveTextContent(
      "Facebook, Instagram y TikTok: @somoslatinpro",
    );
  });

  it("lets the user pause the animated hero text (WCAG 2.2.2)", () => {
    render(<Home />);
    const pause = screen.getByRole("button", { name: "Pausar textos" });
    expect(pause).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(pause);

    expect(pause).toHaveAttribute("aria-pressed", "true");
    expect(pause.closest("[data-text-motion]")).toHaveAttribute(
      "data-text-motion",
      "paused",
    );
  });

  it("gives every image a text alternative", () => {
    const { container } = render(<Home />);
    const images = container.querySelectorAll("img");
    expect(images.length).toBeGreaterThan(0);
    images.forEach((img) => expect(img).toHaveAttribute("alt"));
    expect(screen.getAllByAltText("Latin Pro").length).toBeGreaterThan(0);
  });

  it("embeds SportsActivityLocation JSON-LD", () => {
    const { container } = render(<Home />);
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).not.toBeNull();
    const data = JSON.parse(script!.textContent ?? "{}");
    expect(data["@type"]).toBe("SportsActivityLocation");
    expect(data.name).toBe("Latin Pro");
  });

  it("has no WhatsApp reminders switch and no email field (ADR-0010, ADR-0022)", () => {
    const { container } = render(<Home />);
    expect(screen.queryByText(/Recordatorios por WhatsApp/)).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(container.querySelector('input[type="email"]')).toBeNull();
  });
});
