import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { PackageListItem } from "@/lib/catalog/packages";

import { EMPTY_TEXT, EMPTY_TITLE, INACTIVE_TAG, LIST_SUBTITLE, PackageList } from "./package-list";

const packages: PackageListItem[] = [
  {
    id: "p1",
    name: "Paquete de 8 clases",
    discipline: "Gimnasia artística",
    hasLevels: true,
    modality: "competitive",
    level: 2,
    classesPerMonth: 8,
    priceCop: 180000,
    active: true,
  },
  {
    id: "p2",
    name: "Paquete recreativo",
    discipline: "Gimnasia artística",
    hasLevels: true,
    modality: "recreational",
    level: null,
    classesPerMonth: 4,
    priceCop: 90000,
    active: false,
  },
];

describe("PackageList (S12, 'Admin · … · paquetes')", () => {
  it("lists every package with its price, discipline, modality and level", () => {
    render(<PackageList packages={packages} />);

    expect(screen.getByText(LIST_SUBTITLE)).toBeInTheDocument();
    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(
      within(rows[0]).getByText("$180.000 COP al mes · Gimnasia artística · Competitivo · Nivel 2"),
    ).toBeInTheDocument();
    expect(
      within(rows[1]).getByText("$90.000 COP al mes · Gimnasia artística · Recreativo"),
    ).toBeInTheDocument();
  });

  it("marks an inactive package, which the athlete no longer sees", () => {
    render(<PackageList packages={packages} />);

    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(within(rows[0]).queryByText(`· ${INACTIVE_TAG}`)).not.toBeInTheDocument();
    expect(within(rows[1]).getByText(`· ${INACTIVE_TAG}`)).toBeInTheDocument();
  });

  it("links every row to its own edit screen, named for screen readers", () => {
    render(<PackageList packages={packages} />);

    expect(screen.getByRole("link", { name: "Editar Paquete de 8 clases" })).toHaveAttribute(
      "href",
      "/admin/paquetes/p1",
    );
    expect(screen.getByRole("link", { name: "Editar Paquete recreativo" })).toHaveAttribute(
      "href",
      "/admin/paquetes/p2",
    );
  });

  it("offers 'Nuevo paquete' once", () => {
    render(<PackageList packages={packages} />);

    const link = screen.getByRole("link", { name: "Nuevo paquete" });
    expect(link).toHaveAttribute("href", "/admin/paquetes/nuevo");
  });

  it("shows the designed empty state instead of an empty card", () => {
    render(<PackageList packages={[]} />);

    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
    expect(screen.getByText(EMPTY_TEXT)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Nuevo paquete" })).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
