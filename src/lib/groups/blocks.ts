/*
 * Words of the schedules. Groups that train at the same time go in one card (L65): the cards
 * of a dated week are built in lib/schedule/agenda.
 */

/** "15:30 a 17:30" */
export function timeRange({ startsAt, endsAt }: { startsAt: string; endsAt: string }): string {
  return `${startsAt} a ${endsAt}`;
}

/** "1 deportista", "12 deportistas" */
export function athleteCount(count: number): string {
  return count === 1 ? "1 deportista" : `${count} deportistas`;
}
