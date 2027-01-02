/*
 * Everything the app leaves on a phone or a computer, in one list (log L106). A session closed, a
 * lost phone and a new version of the app all depend on knowing what is there, so kept.test.ts
 * fails when the code keeps something that is not here, or stops keeping something that is.
 *
 * Health, documents, payments and contacts are never kept (ADR-0027, ADR-0036).
 *
 * What is not on the list is not kept: the data of a screen is read again from the server each time
 * (see "When a screen changes" in AGENTS.md).
 */

type Kept = {
  name: string;
  where: "cache" | "database" | "local" | "session";
  /** The only file that reads and writes it. */
  owner: string;
  holds: string;
  /** What to do when its shape changes, so nobody is left with the earlier one. */
  onChange: string;
};

const WORKER = "public/sw.js";
const QUEUE = "src/lib/attendance/queue.ts";
const PUSH = "src/lib/notices/device.ts";

export const KEPT_ON_DEVICE: readonly Kept[] = [
  {
    name: "latinpro-pages-v1",
    where: "cache",
    owner: WORKER,
    holds: "“Sin conexión” and “Asistencia” of who is signed in: hours, names and the state of each class",
    onChange:
      "Nothing for a new design: each copy brings its own code and is replaced whole the next time the app opens with signal. If an earlier copy must not open any more, raise the number of its name: the worker deletes the others",
  },
  {
    name: "latinpro-assets-v1",
    where: "cache",
    owner: WORKER,
    holds: "The files those copies name",
    onChange: "The same number as the pages: a page without its files does not open",
  },
  {
    name: "latinpro-basics-v1",
    where: "cache",
    owner: WORKER,
    holds: "The page that says there is no signal, without data of anybody",
    onChange: "Raise its number to replace it now; otherwise it is replaced after a week",
  },
  {
    name: "latinpro-asistencia",
    where: "database",
    owner: QUEUE,
    holds: "Marks that wait for signal: ids, never names",
    onChange: "Never deleted, they are work not sent yet: the steps are in src/lib/attendance/stored-marks.ts",
  },
  {
    name: "latinpro-push-owner",
    where: "local",
    owner: PUSH,
    holds: "The id of who turned on the notices here",
    onChange: "A new name; whoever has the earlier one turns them on again",
  },
  {
    name: "latinpro-push-confirmed",
    where: "session",
    owner: PUSH,
    holds: "The address of this device already confirmed in this visit",
    onChange: "A new name; it is confirmed again",
  },
  {
    name: "latinpro-push-note-hidden",
    where: "local",
    owner: "src/components/notices/turn-on-note.tsx",
    holds: "That she closed the note that offers the notices",
    onChange: "A new name; the note shows once more",
  },
  {
    name: "latinpro-notices-told-v1",
    where: "local",
    owner: "src/lib/notices/told.ts",
    holds: "The id of the last person who used the app here and the moment of the last notice she was told of",
    onChange: "Raise the number of its name; the message of what is still unread shows once more",
  },
];
