import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CHANGE_TITLE, waitingText } from "@/components/guardians/words";
import type { AthleteHomeData } from "@/lib/home/athlete-data";
import type { AthletePayment } from "@/lib/payments/athlete-data";
import { everyMonth } from "@/lib/payments/due-days";

import { AthleteHome, NO_PLAN_TITLE } from "./athlete-home";

// Wednesday, January 6, 2027, 8 AM in Bogotá.
const now = new Date("2027-01-06T13:00:00Z");
const training = { discipline: "Gimnasia artística", hasLevels: true, modality: "competitive", level: 2 } as const;

const plan = (change = {}) => ({
  packageId: "p",
  personalizedQty: 0,
  effectiveMonth: "2027-01-01",
  name: "Paquete de 8 clases",
  active: true,
  training,
  totalCop: 200000,
  ...change,
});

const payment = (change: Partial<AthletePayment> = {}): AthletePayment => ({
  id: "1",
  period: "2027-01-01",
  totalCop: 200000,
  classesIncluded: null,
  dueOn: null,
  status: "to_confirm",
  rejectionReason: null,
  submittedAt: null,
  confirmedAt: null,
  createdAt: "2027-01-01T05:01:00Z",
  receiptPath: null,
  receiptMimeType: null,
  receiptDeleted: false,
  ...change,
});

function show(change: Partial<AthleteHomeData> = {}) {
  const data: AthleteHomeData = {
    firstName: "Sofía",
    training: ["Gimnasia artística · Nivel 2"],
    month: "2027-01-01",
    nextClass: { date: "2027-01-06", startsAt: "16:00", endsAt: "18:00", detail: "Nivel 2 tarde · Gimnasia artística", href: "/deportista/clases/grupales/g_2026-12-30_1600" },
    payments: [payment()],
    dueDays: everyMonth(5),
    plan: { current: plan(), scheduled: null, monthClasses: null },
    usage: { paidClasses: 8, takenClasses: 5, missedClasses: 1 },
    toBook: 0,
    documents: { asked: 2, pending: 0 },
    nextGuardian: null,
    changes: [],
    cancelled: [],
    ...change,
  };
  render(<AthleteHome data={data} now={now} />);
}

const link = (name: string | RegExp) => screen.queryByRole("link", { name });

describe("athlete home", () => {
  it("shows the designed cards: greeting, next class, payment and the classes of the month", () => {
    show();
    expect(screen.getByText("Hola, Sofía")).toBeInTheDocument();
    expect(screen.getByText("Gimnasia artística · Nivel 2")).toBeInTheDocument();

    const next = screen.getByRole("region", { name: "Próxima clase" });
    expect(within(next).getByText("Hoy · 16:00")).toBeInTheDocument();
    expect(within(next).getByText("Nivel 2 tarde · Gimnasia artística")).toBeInTheDocument();

    const card = link(/Pago de enero/)!;
    expect(card).toHaveAttribute("href", "/deportista/pagos/2027-01");
    expect(card).toHaveTextContent("Por confirmar");
    expect(card).toHaveTextContent("$200.000 COP");
    expect(card).toHaveTextContent("Tu comprobante está en revisión.");

    const month = screen.getByRole("region", { name: "Plan de enero" });
    expect(within(month).getByText("Paquete de 8 clases")).toBeInTheDocument();
    expect(within(month).getByText("5 de 8 clases tomadas este mes")).toBeInTheDocument();
    expect(within(month).getByText("Te quedan 2 clases. Faltaste a 1 clase, que también se descuenta.")).toBeInTheDocument();
    expect(within(month).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "63");

    expect(link("Ver mis clases")).toHaveAttribute("href", "/deportista/clases");
    expect(link(/Subir/)).toBeNull();
  });

  it("another main guardian accepts the terms from here (L102)", () => {
    show({ nextGuardian: "Carlos Ramírez" });
    const card = screen.getByRole("region", { name: CHANGE_TITLE });
    expect(card).toHaveTextContent(waitingText("Carlos Ramírez"));
    expect(within(card).getByRole("link", { name: "Aceptar los términos" })).toHaveAttribute("href", "/bienvenida/acudiente");
  });

  it("offers to upload the receipt of a payment that is due", () => {
    show({ payments: [payment({ status: "pending" })] });
    expect(link(/Pago de enero/)).toHaveTextContent("Vencido");
    expect(link(/Pago de enero/)).toHaveTextContent("Venció el 5 de enero.");
    expect(link("Subir comprobante")).toHaveAttribute("href", "/deportista/pagos/2027-01/comprobante");
  });

  it("shows why a receipt was rejected and offers to send it again", () => {
    show({ payments: [payment({ status: "pending", rejectionReason: "Ilegible: no se ve el monto" })] });
    const card = link(/Pago de enero/);
    expect(card).toHaveTextContent("Rechazado");
    expect(card).toHaveTextContent("Motivo: Ilegible: no se ve el monto");
    expect(card).toHaveTextContent("Venció el 5 de enero.");
    expect(link("Subir de nuevo")).toHaveAttribute("href", "/deportista/pagos/2027-01/comprobante");
  });

  it("names the month of the oldest one when two are due", () => {
    show({
      payments: [
        payment({ id: "0", period: "2026-12-01", status: "pending", dueOn: "2027-01-03", classesIncluded: 3 }),
        payment({ status: "pending" }),
      ],
    });
    expect(link(/Pago de diciembre/)).toBeInTheDocument();
    expect(link(/Pago de enero/)).toBeInTheDocument();
    expect(link("Subir comprobante de diciembre")).toHaveAttribute("href", "/deportista/pagos/2026-12/comprobante");
  });

  it("names the personalized classes of the plan", () => {
    show({ plan: { current: plan({ personalizedQty: 2 }), scheduled: null, monthClasses: null } });
    expect(screen.getByText("2 clases personalizadas")).toBeInTheDocument();
  });

  it("explains the month she joined: some classes now, her plan next month (L59)", () => {
    show({
      plan: { current: null, scheduled: plan({ effectiveMonth: "2027-02-01" }), monthClasses: 5 },
      usage: { paidClasses: 5, takenClasses: 0, missedClasses: 0 },
    });
    const month = screen.getByRole("region", { name: "Plan de enero" });
    expect(within(month).getByText("5 clases de enero")).toBeInTheDocument();
    expect(within(month).getByText("Paquete de 8 clases · Aplica desde el 1 de febrero")).toBeInTheDocument();
    expect(within(month).getByText("0 de 5 clases tomadas este mes")).toBeInTheDocument();
  });

  it("says when a plan that has not started begins", () => {
    show({
      plan: { current: null, scheduled: plan({ effectiveMonth: "2027-02-01" }), monthClasses: null },
      usage: { paidClasses: null, takenClasses: 0, missedClasses: 0 },
      payments: [],
    });
    const card = screen.getByRole("region", { name: "Tu plan" });
    expect(within(card).getByText("Aplica desde el 1 de febrero")).toBeInTheDocument();
    expect(within(card).queryByRole("progressbar")).toBeNull();
  });

  it("offers to book the personalized classes she has left", () => {
    show({ toBook: 2 });
    const card = within(screen.getByRole("region", { name: "Clases personalizadas" }));
    expect(card.getByText("2 clases por agendar")).toBeInTheDocument();
    expect(card.getByRole("link")).toHaveAttribute("href", "/deportista/clases/personalizadas/agendar");
  });

  it("leads to the detail of a personalized class when it is the next one", () => {
    show({ nextClass: { date: "2027-01-07", startsAt: "09:00", endsAt: "10:00", detail: "Clase personalizada · con Laura", href: "/x" } });
    expect(link("Ver detalle")).toHaveAttribute("href", "/x");
  });

  it("says first which classes the academy cancelled", () => {
    show({
      changes: [
        {
          id: "x", groupId: "g", groupName: "Nivel 2 tarde", date: "2027-01-11", startsAt: "16:00", endsAt: "18:00",
          reason: "Reyes Magos", makeup: false, makeupDate: null, makeupStartsAt: null, makeupEndsAt: null,
        },
      ],
    });
    expect(screen.getByRole("region", { name: "Cambios en tus clases" })).toHaveTextContent(
      "Lunes 11 de enero · 16:00 a 18:00Nivel 2 tarde · Reyes MagosNo se repone",
    );
  });

  it("says when she has no classes scheduled", () => {
    show({ nextClass: null });
    expect(screen.getByText("No tienes clases programadas")).toBeInTheDocument();
  });

  describe("without a plan", () => {
    const empty = {
      plan: { current: null, scheduled: null, monthClasses: null },
      usage: { paidClasses: null, takenClasses: 0, missedClasses: 0 },
      payments: [],
    };

    it("shows the designed empty state alone, with a way to ask", () => {
      show({ ...empty, nextClass: null });
      expect(screen.getByRole("heading", { name: NO_PLAN_TITLE })).toBeInTheDocument();
      expect(screen.getAllByRole("link").map(({ textContent }) => textContent)).toEqual(["escríbenos por WhatsApp"]);
      expect(screen.queryByRole("region", { name: "Próxima clase" })).toBeNull();
    });

    it("keeps her classes and a payment that is due", () => {
      show({ ...empty, payments: [payment({ period: "2026-12-01", status: "pending" })] });
      expect(screen.getByRole("region", { name: "Próxima clase" })).toBeInTheDocument();
      expect(link("Subir comprobante")).toHaveAttribute("href", "/deportista/pagos/2026-12/comprobante");
    });
  });

  it("says how many documents are missing, only while there are some", () => {
    show();
    expect(link("Ver documentos")).toBeNull();
    show({ documents: { asked: 3, pending: 2 } });
    expect(screen.getByRole("region", { name: "Documentos" })).toHaveTextContent("Te faltan 2 de 3 documentos.");
    expect(link("Ver documentos")).toHaveAttribute("href", "/deportista/documentos");
  });
});
