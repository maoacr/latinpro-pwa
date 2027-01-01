import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refresh, success } = vi.hoisted(() => ({ refresh: vi.fn(), success: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("next/form", () => ({ default: (props: React.ComponentProps<"form">) => <form {...props} /> }));
vi.mock("sonner", () => ({ toast: { success } }));

import { DocumentsLink, NOTHING_ASKED } from "@/components/account/documents-link";
import type { ListedDocument } from "@/lib/documents/data";
import {
  type ChecklistItem,
  type DeleteDocumentAction,
  type DeleteManyResult,
  type DeliveredDocument,
  progressOf,
} from "@/lib/documents/document";
import { parseDocumentFilters } from "@/lib/documents/filters";
import type { RequestedDocument, SaveRequestAction, SwitchRequestAction } from "@/lib/documents/requests";

import { AdminDocuments, DELIVERED_TITLE, NONE_TEXT as NO_FILES, NO_MATCH_TITLE } from "./admin-documents";
import { DELETED, DELETE_ERROR, DocumentChecklist } from "./checklist";
import { COUNT_CHANGED } from "./delete-all";
import { BY_ACADEMY } from "./document-row";
import { CONFIGURE, EMPTY, OUT_NOTE, PersonDocuments, RETIRED_NOTE } from "./person-documents";
import { ADDED, NONE_TEXT, RENAMED, RequestedDocuments, SWITCHED, SWITCH_ERROR } from "./requested-documents";

const MEDICAL: DeliveredDocument = {
  id: "d1", name: "Certificado médico", mimeType: "application/pdf", sizeBytes: 430_000,
  uploadedAt: "2026-12-30T15:00:00Z", byAcademy: false,
};
const IMAGE: DeliveredDocument = { ...MEDICAL, id: "d2", name: "Autorización de imagen", mimeType: "image/webp", byAcademy: true };
const delivered = (document: DeliveredDocument, requested = true): ChecklistItem => ({
  requestId: `r-${document.id}`, name: document.name, requested, document,
});
const PENDING_ITEM: ChecklistItem = { requestId: "r-3", name: "Carnet de la EPS", requested: true, document: null };

const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const confirm = (name: string) =>
  act(async () => void fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name })));

beforeEach(() => {
  refresh.mockReset();
  success.mockReset();
});

describe("DocumentChecklist (what the academy asks, ADR-0033)", () => {
  const show = (items: ChecklistItem[], deleteDocument: DeleteDocumentAction = vi.fn(), uploadPath: string | null = "/subir") =>
    render(<DocumentChecklist items={items} empty={{ title: "Nada", text: "Aún" }} uploadPath={uploadPath} deleteDocument={deleteDocument} />);

  it("tells the pending ones from the delivered ones", () => {
    show([PENDING_ITEM, delivered(IMAGE), delivered(MEDICAL)]);
    const [pending, image, medical] = screen.getAllByRole("listitem");
    expect(pending).toHaveTextContent("Carnet de la EPSPendienteSubir");
    expect(within(pending).getByRole("link", { name: "Subir Carnet de la EPS" })).toHaveAttribute("href", "/subir/r-3");
    expect(within(pending).queryByRole("button")).toBeNull();
    expect(image).toHaveTextContent(`Autorización de imagenFoto · 420 KB · 30 dic 2026${BY_ACADEMY}Entregado`);
    expect(medical).not.toHaveTextContent(BY_ACADEMY);
    expect(within(medical).getByRole("link", { name: "Ver Certificado médico" })).toHaveAttribute("href", "/api/documentos/d1");
    expect(within(medical).getByRole("link", { name: "Reemplazar Certificado médico" })).toHaveAttribute("href", "/subir/r-d1");
  });

  it("keeps the file of what is no longer asked, without replacing it", () => {
    show([delivered(MEDICAL, false)]);
    const row = within(screen.getByRole("listitem"));
    expect(row.getByText("Ya no se pide")).toBeInTheDocument();
    expect(row.getByRole("link", { name: "Ver Certificado médico" })).toBeInTheDocument();
    expect(row.queryByRole("link", { name: /Reemplazar/ })).toBeNull();
    expect(row.getByRole("button", { name: "Eliminar Certificado médico" })).toBeInTheDocument();
  });

  it("asks before deleting, says which one, and gives the focus back to the list", async () => {
    const action = vi.fn<DeleteDocumentAction>(async () => ({ status: "deleted" }));
    show([delivered(IMAGE), delivered(MEDICAL)], action);
    await press("Eliminar Certificado médico");
    expect(screen.getByRole("alertdialog", { name: "¿Eliminar documento?" })).toHaveTextContent(
      "Se eliminará el archivo de «Certificado médico». No se puede deshacer.",
    );
    expect(action).not.toHaveBeenCalled();
    await confirm("Eliminar documento");
    expect(action).toHaveBeenCalledExactlyOnceWith("d1");
    expect(success).toHaveBeenCalledExactlyOnceWith(DELETED);
    await waitFor(() => expect(screen.getByRole("region", { name: "Documentos" })).toHaveFocus());
  });

  it("keeps the dialog open when it fails", async () => {
    show([delivered(MEDICAL)], async () => Promise.reject(new Error("network")));
    await press("Eliminar Certificado médico");
    await confirm("Eliminar documento");
    expect(within(screen.getByRole("alertdialog")).getByRole("alert")).toHaveTextContent(DELETE_ERROR);
    expect(success).not.toHaveBeenCalled();
  });

  it("says when nothing is asked", () => {
    show([]);
    expect(screen.getByRole("heading", { name: "Nada" })).toBeInTheDocument();
  });
});

describe("DocumentsLink (Mi cuenta)", () => {
  it.each([
    [[PENDING_ITEM, delivered(MEDICAL)], "Te falta 1 de 2 documentos."],
    [[], NOTHING_ASKED],
  ])("says how many are pending", (items, text) => {
    render(<DocumentsLink audience="athlete" progress={progressOf(items)} />);
    const link = screen.getByRole("link", { name: /Mis documentos/ });
    expect(link).toHaveTextContent(text);
    expect(link).toHaveAttribute("href", "/deportista/documentos");
  });
});

describe("PersonDocuments (admin)", () => {
  const show = (props: Partial<React.ComponentProps<typeof PersonDocuments>>) =>
    render(
      <PersonDocuments
        audience="athlete" personId="a1" out={false} items={[]} deleteDocument={vi.fn()} deleteAll={vi.fn()} {...props}
      />,
    );

  it("shows what is pending, and uploads it for her", () => {
    show({ items: [PENDING_ITEM, delivered(MEDICAL)] });
    expect(screen.getByText("Le falta 1 de 2 documentos.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Subir Carnet de la EPS" })).toHaveAttribute(
      "href", "/admin/deportistas/a1/documentos/subir/r-3",
    );
    // One file is deleted from its row.
    expect(screen.queryByRole("button", { name: "Eliminar todos" })).toBeNull();
  });

  it("shows the permission of photos and videos, which nobody deletes (ADR-0040)", () => {
    show({ items: [delivered(MEDICAL)], permission: { answer: "none", answeredBy: "guardian" } });
    expect(screen.getByText("Le falta 1 de 2 documentos.")).toBeInTheDocument();
    const [row] = screen.getAllByRole("listitem");
    expect(row).toHaveTextContent(/^Permiso para usar fotos y videos.*Pendiente$/);
    expect(within(row).getByRole("link")).toHaveAttribute("href", "/admin/deportistas/a1?tab=terminos");
    expect(within(row).queryByRole("button")).toBeNull();
  });

  it("deletes all of a coach only once the word is typed", async () => {
    const deleteAll = vi.fn(async (): Promise<DeleteManyResult> => ({ status: "deleted", count: 2 }));
    show({ audience: "coach", personId: "c1", items: [PENDING_ITEM, delivered(IMAGE), delivered(MEDICAL)], deleteAll });
    expect(screen.getByRole("link", { name: "Subir Carnet de la EPS" })).toHaveAttribute(
      "href", "/admin/entrenadores/c1/documentos/subir/r-3",
    );
    await press("Eliminar todos");
    const dialog = within(screen.getByRole("alertdialog"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Se eliminarán 2 documentos de este entrenador.");
    const word = dialog.getByLabelText("Escribe ELIMINAR para confirmar");
    fireEvent.change(word, { target: { value: "eliminar" } });
    expect(dialog.getByRole("button", { name: "Eliminar todos" })).toBeDisabled();
    fireEvent.change(word, { target: { value: "ELIMINAR" } });
    await confirm("Eliminar todos");
    expect(deleteAll).toHaveBeenCalledExactlyOnceWith("ELIMINAR");
    expect(success).toHaveBeenCalledExactlyOnceWith("Se eliminaron 2 documentos");
  });

  it("leads to the list when nothing is asked", () => {
    show({ audience: "coach" });
    expect(screen.getByRole("heading", { name: EMPTY.title })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: CONFIGURE })).toHaveAttribute("href", "/admin/documentos?de=entrenadores");
  });

  it("a retired athlete has none, and a coach who left keeps hers without uploads", () => {
    const { unmount } = show({ out: true, items: [PENDING_ITEM] });
    expect(screen.getByRole("note")).toHaveTextContent(RETIRED_NOTE);
    expect(screen.queryByRole("link")).toBeNull();
    unmount();
    show({ audience: "coach", out: true, items: [PENDING_ITEM, delivered(MEDICAL)] });
    expect(screen.getByRole("note")).toHaveTextContent(OUT_NOTE);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: /Subir|Reemplazar/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Eliminar Certificado médico" })).toBeInTheDocument();
  });
});

const ASKED: RequestedDocument = { id: "r1", name: "Certificado médico", active: true, delivered: 12, people: 40, files: 13 };

describe("RequestedDocuments (the list of the admin, L88)", () => {
  const show = (requests: RequestedDocument[], answers: { save?: SaveRequestAction; change?: SwitchRequestAction } = {}) => {
    const saveRequest = vi.fn<SaveRequestAction>(answers.save ?? (async () => ({ status: "saved" })));
    const switchRequest = vi.fn<SwitchRequestAction>(answers.change ?? (async () => ({ status: "saved" })));
    render(<RequestedDocuments audience="athlete" requests={requests} saveRequest={saveRequest} switchRequest={switchRequest} />);
    return { saveRequest, switchRequest };
  };
  const form = (name: string) => within(screen.getByRole("form", { name }));
  const write = (name: string, value: string) =>
    fireEvent.change(form(name).getByLabelText("Nombre del documento"), { target: { value } });

  it("adds one, and leaves the field ready for the next", async () => {
    const { saveRequest } = show([]);
    expect(screen.getByText(NONE_TEXT.athlete)).toBeInTheDocument();
    await press("Agregar");
    const field = form("Agregar documento").getByLabelText("Nombre del documento");
    expect(field).toHaveAccessibleDescription("Escribe el nombre del documento.");
    expect(field).toHaveFocus();
    expect(saveRequest).not.toHaveBeenCalled();
    write("Agregar documento", "Hoja de vida");
    await press("Agregar");
    expect(saveRequest).toHaveBeenCalledExactlyOnceWith(null, "Hoja de vida");
    expect(success).toHaveBeenCalledExactlyOnceWith(ADDED);
    expect(field).toHaveValue("");
  });

  it.each([
    ["exists", "Ya está en la lista."],
    ["switched-off", "Ya está en la lista, pero dejó de pedirse."],
    ["error", "No pudimos guardar el documento."],
  ] as const)("keeps the text and explains %s", async (status, message) => {
    show([ASKED], { save: async () => ({ status }) });
    write("Agregar documento", "certificado médico");
    await press("Agregar");
    const field = form("Agregar documento").getByLabelText("Nombre del documento");
    expect(field).toHaveAccessibleDescription(expect.stringContaining(message));
    expect(field).toHaveValue("certificado médico");
  });

  it("says how many delivered it, and corrects its name in its own row", async () => {
    const { saveRequest } = show([ASKED]);
    expect(screen.getByRole("listitem")).toHaveTextContent("Entregado por 12 de 40 deportistas");
    await press("Editar Certificado médico");
    expect(form("Editar Certificado médico").getByLabelText("Nombre del documento")).toHaveFocus();
    write("Editar Certificado médico", "Certificado de aptitud");
    await press("Guardar");
    expect(saveRequest).toHaveBeenCalledExactlyOnceWith("r1", "Certificado de aptitud");
    expect(success).toHaveBeenCalledExactlyOnceWith(RENAMED);
    expect(screen.queryByRole("form", { name: "Editar Certificado médico" })).toBeNull();
  });

  it("asks before it stops asking, and says that the files stay", async () => {
    const { switchRequest } = show([ASKED]);
    await press("Dejar de pedir Certificado médico");
    expect(screen.getByRole("alertdialog", { name: "¿Dejar de pedir «Certificado médico»?" })).toHaveTextContent(
      "Las deportistas dejarán de verlo como pendiente. Los 13 archivos ya entregados se conservan.",
    );
    expect(switchRequest).not.toHaveBeenCalled();
    await confirm("Dejar de pedir");
    expect(switchRequest).toHaveBeenCalledExactlyOnceWith("r1", false);
    expect(success).toHaveBeenCalledExactlyOnceWith(SWITCHED.off);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks for it again, or says that it could not", async () => {
    const { switchRequest } = show([{ ...ASKED, active: false }], { change: async () => ({ status: "error" }) });
    expect(screen.getByRole("listitem")).toHaveTextContent("Ya no se pide");
    await press("Volver a pedir Certificado médico");
    expect(switchRequest).toHaveBeenCalledExactlyOnceWith("r1", true);
    expect(screen.getByRole("alert")).toHaveTextContent(SWITCH_ERROR);
  });
});

describe("AdminDocuments ('Admin · … · documentos')", () => {
  const listed: ListedDocument = { ...MEDICAL, ownerId: "a1", ownerName: "Sofía Ramírez" };
  const show = (props: Partial<React.ComponentProps<typeof AdminDocuments>> = {}) =>
    render(
      <AdminDocuments
        filters={parseDocumentFilters({ q: "medico", dias: "7" })}
        requests={[ASKED]}
        saveRequest={vi.fn()}
        switchRequest={vi.fn()}
        documents={[listed]}
        more={false}
        totals={{ documents: 128, people: 42 }}
        deleteEvery={vi.fn()}
        {...props}
      />,
    );

  it("has a list for the athletes and another one for the coaches", () => {
    show();
    const group = within(screen.getByRole("group", { name: "De quién" }));
    expect(group.getByRole("link", { name: "Deportistas" })).toHaveAttribute("aria-current", "true");
    expect(group.getByRole("link", { name: "Entrenadores" })).toHaveAttribute("href", "/admin/documentos?de=entrenadores");
    expect(screen.getByRole("region", { name: "Documentos solicitados" })).toHaveTextContent("Certificado médico");
  });

  it("names the person and the document, and leads to both", () => {
    show();
    const files = within(screen.getByRole("region", { name: DELIVERED_TITLE }));
    expect(files.getByRole("link", { name: "Sofía Ramírez" })).toHaveAttribute("href", "/admin/deportistas/a1?tab=documentos");
    expect(files.getByRole("link", { name: "Ver Certificado médico de Sofía Ramírez" })).toHaveAttribute("href", "/api/documentos/d1");
    expect(screen.getByRole("searchbox", { name: "Buscar por deportista o documento" })).toHaveValue("medico");
    expect(screen.getByRole("link", { name: "Últimos 7 días" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Últimos 30 días" })).toHaveAttribute("href", "/admin/documentos?q=medico&dias=30");
    expect(screen.queryByRole("link", { name: "Ver más" })).toBeNull();
  });

  it("shows more only when there are more", () => {
    show({ more: true });
    expect(screen.getByRole("link", { name: "Ver más" })).toHaveAttribute("href", "/admin/documentos?q=medico&dias=7&ver=100");
  });

  it("tells an empty academy from a search without results, and stays with the coaches", () => {
    const filters = parseDocumentFilters({ de: "entrenadores", q: "nada" });
    const { unmount } = show({ documents: [], filters });
    expect(screen.getByRole("heading", { name: NO_MATCH_TITLE })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Limpiar filtros" })).toHaveAttribute("href", "/admin/documentos?de=entrenadores");
    unmount();
    show({ documents: [], filters, totals: { documents: 0, people: 0 } });
    expect(screen.getByRole("region", { name: DELIVERED_TITLE })).toHaveTextContent(NO_FILES.coach);
    expect(screen.queryByRole("button", { name: "Eliminar todos los documentos" })).toBeNull();
  });

  it("says how many it deletes, also with a filter, and does nothing if the count changed", async () => {
    const deleteEvery = vi.fn(async (): Promise<DeleteManyResult> => ({ status: "changed" }));
    show({ deleteEvery });
    await press("Eliminar todos los documentos");
    const dialog = within(screen.getByRole("alertdialog", { name: "¿Eliminar todos los documentos?" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Se eliminarán 128 documentos de 42 deportistas. No se puede deshacer.");
    fireEvent.change(dialog.getByLabelText("Escribe ELIMINAR para confirmar"), { target: { value: "ELIMINAR" } });
    await confirm("Eliminar todos los documentos");
    expect(dialog.getByRole("alert")).toHaveTextContent(COUNT_CHANGED);
    expect(refresh).toHaveBeenCalledOnce();
    expect(success).not.toHaveBeenCalled();
  });
});
