# Requested documents of athletes and coaches (phase 1)

The module did not exist: "Documentos" was in the menu and opened nothing, and a PDF was kept as heavy as it came. Docs ADR-0033, ADR-0014 and ADR-0036, logs L87 and L88.

## Specs

- D1 — The admin decides what is asked, in one list for the athletes and another one for the coaches: adds, corrects the name, stops asking and asks again. Nobody writes a free name.
- D2 — Each athlete and each coach sees what is pending and delivered in "Mis documentos", and uploads, opens, replaces and deletes hers. Never two files for the same document.
- D3 — The admin does the same for anybody, deletes all of one person or of a whole list by typing "ELIMINAR", and searches every delivered file.
- D4 — A coach reads the ones of her athletes, in "Resumen". Hers are only for her and the admins.
- D5 — Retiring an athlete deletes her documents, rows and files. "Dar de baja" keeps the ones of a coach, and deleting her account deletes them.
- D6 — Every PDF is kept as light as it can be without losing legibility, receipts included.

## Where the rules live

| Rule | Where |
| --- | --- |
| Who reads and changes each list and document, one file per document, limits, audit | `requested_documents` and `documents` (RLS) and their functions, migration `20270110100000` |
| Who opens a file | storage policy of `documents`: only with a visible row |
| Pending, delivered, no longer asked | `loadChecklist` in `lib/documents/data`, drawn by `components/documents/checklist` |
| Real type of a file | `lib/files/kind` |
| Weight of a PDF, and which ones are not touched | `lib/files/optimize-pdf` |
| Path of an upload: inbox, check, lighter copy, link, and only then the previous file goes | `lib/documents/store`, with `components/documents/use-document-upload` |
| Lighter PDF receipts | `lib/payments/receipt-lighten` |
| Files that no document uses | job `document-cleanup`, `/api/documentos/limpieza` |

## Log

- L1 — Owner (Dec 31): "Sí, empieza" and "Recuerda que hay que optimizar el peso de todos los documentos que se suben".
- L2 — The file goes to an inbox bucket and not in the body of a server action: Vercel takes 4.5 MB per request.
- L3 — `sharp` and `pdf-lib` are direct dependencies. Only the images of the PDF are rewritten; signed, protected, damaged and CMYK files stay as they came.
- L4 — `FreshOnVisit`: Next.js keeps the screens already visited, so "Nueva deportista" and "Nuevo entrenador" reopened with the credentials of the last person. The upload form uses it too.
- L5 — Owner (Dec 31), after the samples with free names: "es mejor que el Admin sea el que configure cuales son los documentos que necesita", "no debe haber cargado dos documentos del mismo a la vez" and "de la misma manera para con los entrenadores". The free names never reached any database but the local one, so their migration was rewritten instead of corrected by another.
- L6 — A requested document is never deleted, only switched off: what was delivered keeps its name.
- L7 — When the academy stops asking for a document with its form open, the form says so. It used to send her back to the list without a word.
- L8 — Release: the migration goes right after the merge. Before it, "Documentos" shows its error screen and the rest of the app works.
- L9 — Verification: lint, types, unit, pgTAP on a clean database and build pass, and the built app was driven against the real local Auth and Storage with the three roles (deliver, replace, a replacement that fails, two uploads at once, delete, stop asking, retire, leave, and who opens a file). `e2e/documents.spec.ts` was NOT run here (no browser): CI runs it.
