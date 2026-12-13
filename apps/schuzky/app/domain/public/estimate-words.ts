import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { counted } from './counts.ts'
import type { DateAvailability } from './date-availability.ts'

/*
 * The words for what a calendar says: on a meeting's page (`13a`, `13j`) and beside the dates of
 * the two forms (`12a`, `12d`, `12e`). In `public/`, since the date rows write them in the browser.
 */

export const ESTIMATE_LABELS: Readonly<Record<'busy' | 'free' | 'unknown', string>> = {
  busy: 'obsazeno',
  free: 'volno',
  unknown: 'nevíme',
}

/** In place of an estimate or of _Vybrat_ at a date that has begun (`14b`; copy `qid6ne56`). */
export const BEGUN_LABEL = 'už začal'

/** Why somebody whose calendar is shared may still be _nevíme_ (`13j`). */
export const CALENDAR_SILENT = tied`Kalendář Google neodpověděl včas, a tak může stát „nevíme“ i u lidí, kteří kalendář sdílejí.`

/** The sentence under the date rows (`12d`): one of them always stands there. */
export const ROW_NOTES = {
  explained: tied`U hostů a lidí, kteří kalendář nesdílejí, stojí „nevíme“.`,
  silent: CALENDAR_SILENT,
  failed: tied`Kde je pomlčka, odhad se nepodařilo načíst. K uložení schůzky není potřeba.`,
  unlisted: tied`Odhad chybí, protože se nepodařilo načíst členy skupiny.`,
} as const

/** What a screen reader hears for the dash. */
export const ESTIMATE_MISSING = 'odhad chybí'

/** What a screen reader hears when no number came, whatever the number of dates. */
export const FAILED_MESSAGE = tied`Odhad z kalendářů se nepodařilo načíst. K uložení schůzky není potřeba.`

/**
 * The counts a date shows, in their order (`12d`). A zero is left out but for _0 volno_ beside
 * somebody busy, which says that nobody can come.
 */
export function shownCounts(
  said: DateAvailability,
): { count: number; tone: 'busy' | 'free' | 'unknown' }[] {
  let busy = said.busy.length
  return [
    { count: said.free, isShown: said.free > 0 || busy > 0, tone: 'free' as const },
    { count: busy, isShown: busy > 0, tone: 'busy' as const },
    { count: said.unknown, isShown: said.unknown > 0, tone: 'unknown' as const },
  ].flatMap(({ count, isShown, tone }) => (isShown ? [{ count, tone }] : []))
}

/** `6 volno` */
export function countText(count: number, tone: keyof typeof ESTIMATE_LABELS): string {
  return `${count} ${ESTIMATE_LABELS[tone]}`
}

/** `2. termín: 4 volno, 2 obsazeno, 3 nevíme.`, for a screen reader. */
export function countsMessage(dateName: string, said: DateAvailability): string {
  return `${dateName}: ${shownCounts(said)
    .map(({ count, tone }) => countText(count, tone))
    .join(', ')}.`
}

/** In place of the counts of several dates at once, which nobody would listen to the end. */
export function recountedMessage(dates: number): string {
  return tied`Odhad z kalendářů se přepočítal u ${dates} ${counted(dates, 'termínu', 'termínů', 'termínů')}.`
}

/** `2. termín: už začal.`, for a screen reader. */
export function begunMessage(dateName: string): string {
  return `${dateName}: ${BEGUN_LABEL}.`
}

/** Who the calendars of say _obsazeno_, under the row of a date (`12e`). */
export function busyText(names: readonly string[]): string {
  return `Obsazeno: ${names.join(', ')}`
}
