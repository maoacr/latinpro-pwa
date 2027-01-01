import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { AthleteMonth } from "@/lib/attendance/classes";
import type { CoachAthlete, CoachAthleteProfile } from "@/lib/coach-athletes/athletes";
import type { DeliveredDocument } from "@/lib/documents/document";
import { toHealthData } from "@/lib/health/health-data";

import { CoachAthleteList, EMPTY_TITLE, HEALTH_ALERT, NO_EMERGENCY, NO_MATCHES } from "./athlete-list";
import {
  CoachAthleteProfileView,
  CoachAthleteSummary,
  DOCUMENTS_UNAVAILABLE,
  DocumentsCard,
  MONTH_UNAVAILABLE,
  MonthAttendance,
  NO_DOCUMENTS,
  NO_EMERGENCY_TEXT,
  NO_MARKS,
} from "./athlete-profile";
import { EARLIER_LABEL, NONE_REPORTED, NO_HEALTH_TEXT } from "./health-card";

const gym = { discipline: "Gimnasia artística", hasLevels: true, modality: "competitive" } as const;
const sofia: CoachAthlete = {
  id: "a1",
  name: "Sofía Ramírez",
  training: [{ ...gym, level: 2 }],
  emergency: { name: "Marta Ruiz", phone: "3001234567" },
  hasHealthAlert: true,
};
const mateo: CoachAthlete = { id: "a2", name: "Mateo Gómez", training: [{ ...gym, level: 3 }], emergency: null, hasHealthAlert: false };

const rows = () => within(screen.getByRole("region", { name: "Lista de deportistas" })).queryAllByRole("listitem");

describe("list ('Entrenador · … · deportistas')", () => {
  it("has the call and the alert of each athlete one tap away", () => {
    render(<CoachAthleteList athletes={[mateo, sofia]} />);
    const [first, second] = rows();
    expect(within(second).getByRole("link", { name: /^Sofía Ramírez/ })).toHaveAttribute("href", "/entrenador/deportistas/a1");
    expect(within(second).getByRole("link", { name: /^Sofía Ramírez/ })).toHaveTextContent(HEALTH_ALERT);
    expect(within(second).getByText("Nivel 2 · Gimnasia artística")).toBeInTheDocument();
    expect(within(second).getByRole("link", { name: "Llamar al contacto de emergencia de Sofía Ramírez" })).toHaveAttribute(
      "href",
      "tel:+573001234567",
    );
    expect(first).toHaveTextContent(NO_EMERGENCY);
    expect(first).not.toHaveTextContent(HEALTH_ALERT);
    expect(within(first).getAllByRole("link")).toHaveLength(1);
  });

  it("searches and filters without leaving the page", () => {
    render(<CoachAthleteList athletes={[mateo, sofia]} />);
    const search = screen.getByRole("searchbox", { name: "Buscar deportista" });
    fireEvent.change(search, { target: { value: "sofia" } });
    expect(rows()).toHaveLength(1);
    expect(window.location.search).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Nivel 3" }));
    expect(screen.getByRole("button", { name: "Nivel 3" })).toHaveAttribute("aria-pressed", "true");
    expect(rows()).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent(NO_MATCHES);
    fireEvent.change(search, { target: { value: "" } });
    expect(rows()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Todas" }));
    expect(rows()).toHaveLength(2);
  });

  it("has no filter when all train the same, and says when there is nobody", () => {
    const view = render(<CoachAthleteList athletes={[sofia]} />);
    expect(screen.queryByRole("group", { name: "Filtrar por nivel" })).not.toBeInTheDocument();
    view.unmount();
    render(<CoachAthleteList athletes={[]} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });
});

const profile: CoachAthleteProfile = {
  id: "a1",
  name: "Sofía Ramírez",
  initials: "SR",
  emergency: { name: "Marta Ruiz", phone: "3001234567" },
  hasHealthAlert: true,
  training: [{ ...gym, level: 2 }],
  groups: [
    {
      id: "g1",
      name: "Nivel 2 tarde",
      slots: [
        { weekday: 2, startsAt: "16:00", endsAt: "18:00" },
        { weekday: 4, startsAt: "16:00", endsAt: "18:00" },
      ],
    },
  ],
  contact: { phone: "3109876543", address: "Carrera 12 # 3-45", neighborhood: "Centro", city: "Fusagasugá" },
  health: { ...toHealthData(null), allergies: "Penicilina", medications: "Ninguna", eps: "Sanitas" },
};

const DOCUMENT: DeliveredDocument = {
  id: "d1",
  name: "Certificado médico",
  mimeType: "application/pdf",
  sizeBytes: 430_000,
  uploadedAt: "2026-12-30T15:00:00Z",
  byAcademy: false,
};

const show = (change: Partial<CoachAthleteProfile> = {}, documents: DeliveredDocument[] | null = [DOCUMENT]) => {
  const athlete = { ...profile, ...change };
  return render(
    <CoachAthleteProfileView athlete={athlete} tab="resumen">
      <CoachAthleteSummary athlete={athlete} today="2027-01-01" attendance={<p>mes</p>} documents={<DocumentsCard documents={documents} />} />
    </CoachAthleteProfileView>,
  );
};

describe("profile ('Entrenador · … · deportista perfil')", () => {
  it("opens her documents, without a way to change them", () => {
    show();
    const card = within(screen.getByRole("region", { name: "Documentos" }));
    expect(card.getByRole("listitem")).toHaveTextContent("Certificado médicoPDF · 420 KB · 30 dic 2026");
    expect(card.getByRole("link", { name: "Ver Certificado médico" })).toHaveAttribute("href", "/api/documentos/d1");
    expect(card.queryByRole("button")).toBeNull();
  });

  it.each([
    [[], NO_DOCUMENTS],
    [null, DOCUMENTS_UNAVAILABLE],
  ])("says when there are none or they could not be read", (documents, text) => {
    show({}, documents);
    expect(screen.getByRole("region", { name: "Documentos" })).toHaveTextContent(text);
    expect(screen.getByRole("link", { name: "Llamar al contacto de emergencia" })).toBeInTheDocument();
  });

  it("puts the emergency contact first, with the call, and health next", () => {
    show();
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      "Sofía Ramírez",
      "Contacto de emergencia",
      "Información de salud",
      "Documentos",
      "Contacto",
    ]);
    const card = within(screen.getByRole("region", { name: "Contacto de emergencia" }));
    expect(card.getByText("Marta Ruiz")).toBeInTheDocument();
    expect(card.getByText("300 123 4567")).toBeInTheDocument();
    expect(card.getByRole("link", { name: "Llamar al contacto de emergencia" })).toHaveAttribute("href", "tel:+573001234567");
  });

  it("shows her own words, and the ones of the artboard where she left it blank", () => {
    show();
    const health = within(screen.getByRole("region", { name: "Información de salud" }));
    expect(health.getByText("Sensible")).toBeInTheDocument();
    expect(health.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "AlergiasPenicilina",
      `Lesiones${NONE_REPORTED}`,
      `Condiciones médicas${NONE_REPORTED}`,
      "MedicaciónNinguna",
      "Tipo de sangreSin registrar",
      "EPSSanitas",
    ]);
  });

  const row = (label: string) =>
    within(screen.getByRole("region", { name: "Información de salud" })).getByText(label).closest("li")!;

  it("says how long ago each injury was, and as she remembers it (L104)", () => {
    const injuries = [
      { name: "Esguince de tobillo", date: "2026-10-01" },
      { name: "Fractura de muñeca", date: "2024-03" },
      { name: "Golpe en la rodilla", date: "2023" },
    ];
    show({ health: { ...profile.health, injuries, medicalConditions: "Asma" } });
    expect(within(row("Lesiones")).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Esguince de tobillo1 de octubre de 2026 · hace 3 meses",
      "Fractura de muñecamarzo de 2024 · hace 2 años y 10 meses",
      "Golpe en la rodilla2023 · hace unos 4 años",
    ]);
    expect(row("Condiciones médicas")).toHaveTextContent("Asma");
    expect(screen.queryByText(EARLIER_LABEL)).toBeNull();
  });

  it("a switch nobody turned on never reads as a no, and what she wrote before stays", () => {
    show({ health: { ...profile.health, earlierText: "Asma leve" } });
    expect(row("Lesiones")).toHaveTextContent(`Lesiones${NONE_REPORTED}`);
    expect(row("Condiciones médicas")).toHaveTextContent(`Condiciones médicas${NONE_REPORTED}`);
    expect(row(EARLIER_LABEL)).toHaveTextContent("Asma leve");
  });

  it("does not take silence for health", () => {
    show({ health: toHealthData(null) });
    expect(screen.getByText(NO_HEALTH_TEXT)).toBeInTheDocument();
    expect(screen.queryByText("Ninguna reportada")).not.toBeInTheDocument();
  });

  it("works before she fills in her data", () => {
    show({ emergency: null, contact: { phone: null, address: null, neighborhood: null, city: null } });
    expect(screen.getByText(NO_EMERGENCY_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Llamar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Contacto" })).not.toBeInTheDocument();
  });

  it("has her group, her contact and the two tabs, without Pagos nor her ID document", () => {
    show();
    expect(screen.getByText("Nivel 2 tarde · Martes y jueves · 16:00")).toBeInTheDocument();
    expect(screen.getByText("Centro, Fusagasugá")).toBeInTheDocument();
    const tabs = within(screen.getByRole("group", { name: "Secciones de la deportista" })).getAllByRole("link");
    expect(tabs.map((tab) => [tab.textContent, tab.getAttribute("href")])).toEqual([
      ["Resumen", "/entrenador/deportistas/a1"],
      ["Asistencia", "/entrenador/deportistas/a1?tab=asistencia"],
    ]);
    expect(tabs[0]).toHaveAttribute("aria-current", "true");
    expect(document.body).not.toHaveTextContent(/Pagos|Documento(?!s)/);
  });
});

describe("attendance of the month", () => {
  const day = (status: "present" | "absent" | null) =>
    ({ groupId: "g1", groupName: "Nivel 2", date: "2026-12-28", startsAt: "16:00", status, markedAt: null, markedBy: null }) as const;
  const month = (...classes: AthleteMonth["classes"]): AthleteMonth => ({ paidClasses: null, classes });

  it("counts only the marked classes", () => {
    render(<MonthAttendance month={month(day("present"), day("present"), day("absent"), day(null))} />);
    expect(screen.getByText("67 %")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "67");
  });

  it("says when nothing is marked or it could not be read", () => {
    const view = render(<MonthAttendance month={month(day(null))} />);
    expect(screen.getByText(NO_MARKS)).toBeInTheDocument();
    view.unmount();
    render(<MonthAttendance month={null} />);
    expect(screen.getByText(MONTH_UNAVAILABLE)).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
