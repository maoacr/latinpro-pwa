import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { SectionForm } from "@/components/account/section-form";
import { INJURY_MESSAGES, UNKNOWN_MONTH } from "@/lib/health/injuries";
import { EMPTY_STEP_VALUES, type HealthValues, MESSAGES } from "@/lib/onboarding/schema";

import {
  ADD_INJURY,
  CONDITIONS_QUESTION,
  EARLIER_IS_CONDITION,
  EARLIER_IS_INJURY,
  EARLIER_REMOVE,
  EARLIER_TITLE,
  INJURIES_QUESTION,
  LOST_CONDITIONS,
  LOST_INJURIES,
} from "./health-fields";

const SPRAIN = { name: "Esguince", month: "10", year: "2025", day: "" };
const KNEE = { name: "Golpe en la rodilla", month: UNKNOWN_MONTH, year: "2023", day: "" };

function setup(change: Partial<HealthValues> = {}) {
  const saveAction = vi.fn(async () => ({ status: "saved" }) as const);
  const values = { ...EMPTY_STEP_VALUES.salud, ...change };
  render(<SectionForm data={{ section: "salud", seen: null, values, birthDate: "2014-03-14" }} saveAction={saveAction} />);
  const saved = async () => {
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Guardar" })));
    return (saveAction.mock.calls.at(-1) as unknown[] | undefined)?.[1] as HealthValues | undefined;
  };
  return { saved };
}

const question = (name: string) => screen.getByRole("switch", { name });
const turn = (name: string) => fireEvent.click(question(name));
const injury = (number: number) => within(screen.getByRole("group", { name: `Lesión ${number}` }));
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const write = (control: HTMLElement, value: string) => fireEvent.change(control, { target: { value } });

beforeEach(() => vi.clearAllMocks());

describe("injuries (L104)", () => {
  it("the switch starts off, and can stay so", async () => {
    const { saved } = setup();
    for (const name of [INJURIES_QUESTION, CONDITIONS_QUESTION]) expect(question(name)).not.toBeChecked();
    expect(await saved()).toEqual(EMPTY_STEP_VALUES.salud);
  });

  it("asks for the details only when it is on", async () => {
    const { saved } = setup();
    expect(screen.queryByRole("group", { name: "Lesión 1" })).toBeNull();
    turn(INJURIES_QUESTION);
    expect(question(INJURIES_QUESTION)).toBeChecked();
    expect(injury(1).getByLabelText("Nombre de la lesión")).toHaveAttribute("aria-required", "true");
    expect(injury(1).getByLabelText("Día")).toBeDisabled();

    expect(await saved()).toBeUndefined();
    const summary = within(screen.getByRole("alert"));
    expect(summary.getAllByRole("link").map((link) => link.textContent)).toEqual([
      `Lesión 1, nombre: ${INJURY_MESSAGES.nameRequired}`,
      `Lesión 1, mes: ${INJURY_MESSAGES.monthRequired}`,
      `Lesión 1, año: ${INJURY_MESSAGES.yearRequired}`,
    ]);

    // Each error goes away with its field, and the others stay.
    write(injury(1).getByLabelText("Nombre de la lesión"), "Esguince");
    expect(injury(1).getByLabelText("Nombre de la lesión")).not.toHaveAttribute("aria-invalid");
    expect(injury(1).getByLabelText("Mes")).toHaveAccessibleDescription(INJURY_MESSAGES.monthRequired);
    write(injury(1).getByLabelText("Mes"), "10");
    write(injury(1).getByLabelText("Año"), "2025");
    expect(injury(1).getByLabelText("Día")).toBeEnabled();
    expect(await saved()).toMatchObject({ hasInjuries: true, injuries: [SPRAIN] });
  });

  it("adds and removes injuries, and the focus follows", async () => {
    const { saved } = setup({ hasInjuries: true, injuries: [SPRAIN] });
    expect(screen.queryByRole("button", { name: "Quitar lesión 1" })).toBeNull();
    press(ADD_INJURY);
    expect(injury(2).getByLabelText("Nombre de la lesión")).toHaveFocus();
    write(injury(2).getByLabelText("Nombre de la lesión"), KNEE.name);
    write(injury(2).getByLabelText("Mes"), KNEE.month);
    write(injury(2).getByLabelText("Año"), KNEE.year);
    press("Quitar lesión 1");
    expect(injury(1).getByLabelText("Nombre de la lesión")).toHaveFocus();
    expect(await saved()).toMatchObject({ injuries: [KNEE] });
  });

  it("offers no year before she was born", () => {
    setup({ hasInjuries: true, injuries: [SPRAIN] });
    const years = within(injury(1).getByLabelText("Año")).getAllByRole("option");
    expect(years.at(-1)).toHaveTextContent("2014");
  });

  it("says that what was written is lost when it is off, and turning it on brings it back", () => {
    setup({ hasInjuries: true, injuries: [SPRAIN], hasConditions: true, medicalConditions: "Asma" });
    expect(screen.queryByText(LOST_INJURIES)).toBeNull();
    turn(INJURIES_QUESTION);
    turn(CONDITIONS_QUESTION);
    expect(screen.getByText(LOST_INJURIES)).toBeInTheDocument();
    expect(screen.getByText(LOST_CONDITIONS)).toBeInTheDocument();
    turn(INJURIES_QUESTION);
    expect(injury(1).getByLabelText("Nombre de la lesión")).toHaveValue("Esguince");
  });
});

it("medical conditions: the switch asks which", async () => {
  const { saved } = setup();
  turn(CONDITIONS_QUESTION);
  expect(await saved()).toBeUndefined();
  expect(screen.getByLabelText("¿Cuál o cuáles?")).toHaveAccessibleDescription(MESSAGES.medicalConditionsRequired);
  write(screen.getByLabelText("¿Cuál o cuáles?"), "Asma");
  expect(await saved()).toMatchObject({ hasConditions: true, medicalConditions: "Asma" });
});

describe("what she wrote when it was one open text", () => {
  const earlierText = "Asma y un esguince";

  it("stays as it was while she does not say what it is", async () => {
    const { saved } = setup({ earlierText });
    expect(screen.getByRole("region", { name: EARLIER_TITLE })).toHaveTextContent(earlierText);
    for (const control of screen.getAllByRole("switch")) expect(control).not.toBeChecked();
    expect(await saved()).toEqual({ ...EMPTY_STEP_VALUES.salud, earlierText });
  });

  it("goes to the injuries, after the ones she has, and asks when it was", async () => {
    const { saved } = setup({ earlierText, hasInjuries: true, injuries: [SPRAIN] });
    press(EARLIER_IS_INJURY);
    expect(screen.queryByRole("region", { name: EARLIER_TITLE })).toBeNull();
    expect(injury(2).getByLabelText("Nombre de la lesión")).toHaveValue(earlierText);
    expect(injury(2).getByLabelText("Nombre de la lesión")).toHaveFocus();
    expect(await saved()).toBeUndefined();
    expect(injury(2).getByLabelText("Año")).toHaveAccessibleDescription(INJURY_MESSAGES.yearRequired);
  });

  it("goes to the medical conditions, without losing the ones she has", async () => {
    const { saved } = setup({ earlierText, hasConditions: true, medicalConditions: "Diabetes" });
    press(EARLIER_IS_CONDITION);
    expect(screen.getByLabelText("¿Cuál o cuáles?")).toHaveFocus();
    expect(await saved()).toMatchObject({ earlierText: "", medicalConditions: `Diabetes. ${earlierText}` });
  });

  it("is removed only when she says so", async () => {
    const { saved } = setup({ earlierText: "Ninguna" });
    press(EARLIER_REMOVE);
    expect(question(INJURIES_QUESTION)).toHaveFocus();
    expect(await saved()).toEqual(EMPTY_STEP_VALUES.salud);
  });
});
