import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { parseAthleteFilters } from "@/lib/athletes/filters";
import type { AthleteListItem } from "@/lib/athletes/list";

import { AthleteList, EMPTY_TITLE, NO_MATCHES } from "./athlete-list";
import { AthleteListError, AthleteListLoading } from "./athlete-list-states";

const athletes: AthleteListItem[] = [
  {
    id: "1",
    username: "sofiaramirezg",
    name: "Sofía Ramírez",
    initials: "SR",
    photoUrl: "https://storage.test/sofia",
    imageAnswer: null,
    enrollments: [{ discipline: "Gimnasia artística", hasLevels: true, modality: "competitive", level: 2 }],
  },
  {
    id: "2",
    username: "mateogomez",
    name: "Mateo Gómez",
    initials: "MG",
    photoUrl: null,
    imageAnswer: null,
    enrollments: [
      { discipline: "Gimnasia artística", hasLevels: true, modality: "competitive", level: 1 },
      { discipline: "Gimnasia artística", hasLevels: true, modality: "recreational", level: null },
    ],
  },
  { id: "3", username: "anaperez", name: "Ana Pérez", initials: "AP", photoUrl: null, imageAnswer: null, enrollments: [] },
];

describe("AthleteList (S7, 'Admin · … · deportistas')", () => {
  it("lists the athletes with their enrollments", () => {
    render(<AthleteList filters={parseAthleteFilters({})} athletes={athletes} />);
    const items = within(screen.getByRole("region", { name: "Lista de deportistas" })).getAllByRole(
      "listitem",
    );
    expect(items.map((item) => item.textContent)).toEqual([
      "SRSofía RamírezNivel 2 · Gimnasia artística",
      "MGMateo GómezNivel 1 · Gimnasia artística, Recreativo · Gimnasia artística",
      "APAna PérezSin disciplina asignada",
    ]);
    expect(items[0].querySelector("img")).toHaveAttribute("src", "https://storage.test/sofia");
    expect(items[1].querySelector("img")).toBeNull();
    expect(screen.getByRole("link", { name: "Nueva deportista" })).toHaveAttribute(
      "href",
      "/admin/deportistas/nueva",
    );
  });

  it("links every row to the athlete profile (S8)", () => {
    render(<AthleteList filters={parseAthleteFilters({})} athletes={athletes} />);
    const list = screen.getByRole("region", { name: "Lista de deportistas" });
    expect(
      within(list)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/admin/deportistas/1", "/admin/deportistas/2", "/admin/deportistas/3"]);
    expect(within(list).getByRole("link", { name: /Sofía Ramírez/ })).toHaveAttribute(
      "href",
      "/admin/deportistas/1",
    );
  });

  it("renders the search and the status, modality and level filters as links", () => {
    render(
      <AthleteList filters={parseAthleteFilters({ q: "sofi", nivel: "2" })} athletes={athletes} />,
    );
    expect(screen.getByRole("searchbox", { name: "Buscar por nombre o usuario" })).toHaveValue("sofi");

    const status = screen.getByRole("group", { name: "Estado" });
    expect(within(status).getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Activas",
      "Inactivas",
      "Retiradas",
    ]);
    expect(within(status).getByRole("link", { name: "Activas" })).toHaveAttribute("aria-current", "true");
    expect(within(status).getByRole("link", { name: "Retiradas" })).toHaveAttribute(
      "href",
      "/admin/deportistas?q=sofi&estado=retired&nivel=2",
    );

    const level = screen.getByRole("group", { name: "Nivel" });
    expect(within(level).getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Todos los niveles",
      "Prenivel",
      "Nivel 1",
      "Nivel 2",
      "Nivel 3",
      "Nivel 4",
      "Nivel 5",
    ]);
    expect(within(level).getByRole("link", { name: "Nivel 2" })).toHaveAttribute("aria-current", "true");

    const modality = screen.getByRole("group", { name: "Modalidad" });
    expect(within(modality).getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Todas las modalidades",
      "Competitivo",
      "Recreativo",
    ]);
  });

  it("filters by the permission of photos, and then each row says which answer there is (ADR-0040)", () => {
    const filters = parseAthleteFilters({ fotos: "no", nivel: "2" });
    const answers = ["no", "withdrawn", "none"] as const;
    render(
      <AthleteList filters={filters} athletes={athletes.map((athlete, i) => ({ ...athlete, imageAnswer: answers[i] }))} />,
    );
    const photos = within(screen.getByRole("group", { name: "Permiso de fotos y videos" }));
    expect(photos.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Con y sin permiso de fotos", "/admin/deportistas?nivel=2"],
      ["Con permiso", "/admin/deportistas?nivel=2&fotos=si"],
      ["Sin permiso", "/admin/deportistas?nivel=2&fotos=no"],
    ]);
    expect(photos.getByRole("link", { name: "Sin permiso" })).toHaveAttribute("aria-current", "true");
    const rows = within(screen.getByRole("region", { name: "Lista de deportistas" })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Sin permiso$/),
      expect.stringMatching(/Permiso retirado$/),
      expect.stringMatching(/Sin respuesta$/),
    ]);
  });

  it("an empty list of a filter is not an empty academy", () => {
    render(<AthleteList filters={parseAthleteFilters({ fotos: "si" })} athletes={[]} />);
    expect(screen.getByText(NO_MATCHES)).toBeInTheDocument();
  });

  it("shows the empty state with 'Nueva deportista' when the academy has no athletes", () => {
    render(<AthleteList filters={parseAthleteFilters({})} athletes={[]} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Nueva deportista" })).toHaveLength(1);
  });

  it("says nothing matches when filters hide everyone", () => {
    render(<AthleteList filters={parseAthleteFilters({ estado: "retired" })} athletes={[]} />);
    expect(screen.getByText(NO_MATCHES)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).toBeNull();
  });
});

describe("list states ('deportistas cargando / error carga')", () => {
  it("announces the loading skeleton", () => {
    render(<AthleteListLoading />);
    expect(screen.getByRole("status", { name: "Cargando" })).toBeInTheDocument();
  });

  it("shows the designed error with Reintentar", () => {
    const retry = vi.fn();
    render(<AthleteListError onRetry={retry} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("No pudimos cargar esta sección");
    expect(alert).toHaveTextContent("Revisa tu conexión e inténtalo de nuevo.");
    expect(alert).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
