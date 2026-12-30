import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { MyAccount, PRIVACY_NOTE } from "./my-account";

describe("MyAccount ('Deportista · … · mi cuenta')", () => {
  it("shows who she is, what she trains, and that the photo is optional and private", () => {
    render(
      <MyAccount
        account={{
          name: "Sofía Ramírez",
          initials: "SR",
          training: ["Nivel 2 · Gimnasia artística", "Porras"],
          photoUrl: null,
        }}
        savePhotoAction={vi.fn()}
        removePhotoAction={vi.fn()}
      />,
    );
    expect(screen.getByRole("heading", { name: "Sofía Ramírez" })).toBeInTheDocument();
    expect(screen.getByText("SR")).toBeInTheDocument();
    expect(screen.getByText("Nivel 2 · Gimnasia artística")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Agregar foto" })).toBeInTheDocument();
    expect(screen.getByText(PRIVACY_NOTE)).toBeInTheDocument();
  });
});
