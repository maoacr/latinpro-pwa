/** What a bell says, to compare the one on the screen with the database: how many unread, and the last one. */
export const bellMark = (unread: number | null, lastId: string | undefined) => `${unread ?? 0} ${lastId ?? ""}`;
