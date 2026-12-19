import { clockTime, inPrague } from '@vednemesicnik/server-kit/prague-time.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The words of the dashboard's source cards (`11a`–`11e`), through the copywriter (threads `wvvd857m`, `exuj0q9z`, `yqgvvpbs`). */

/** The band of what waits for the person (product decision 9). */
export const WAITING_BAND = 'Čeká na vás'

/** The band of how shared work goes. */
export const PROGRESS_BAND = 'Jak postupuje práce'

/** Publikace's card: the source and the issue in progress. */
export const PUBLIKACE_LABEL = 'Publikace · rozpracované vydání'

/** What Publikace's card counts, under its figure. */
export const ISSUE_PROGRESS_TITLE = 'Články ve vydání'

/** The word after its figure, invariant whatever the number: Publikace's article state. */
export const ISSUE_PROGRESS_UNIT = 'schváleno'

/** Účty's card for its administrator: the source. */
export const UCTY_LABEL = 'Účty'

/** What Účty's card counts, under its figure: the requests that wait for a decision. */
export const REQUESTS_TITLE = 'Žádosti o účet'

/** A source that answered that nothing waits; the card keeps its place and its link. */
export const NOTHING_WAITS = 'Nic nečeká'

/** A source whose last answer did not come or broke the contract, where its last answer stood. */
export const UNAVAILABLE = tied`Počet teď není k dispozici.`

/* Short weekday names, Monday first, as `11b`'s _čt 10. 12._ */
const WEEKDAYS = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne']

function dayWord(days: number): string {
  if (days === 1) return 'den'
  return days >= 2 && days <= 4 ? 'dny' : 'dní'
}

function dayMonth(date: Temporal.PlainDate): string {
  return `${date.day}. ${date.month}.`
}

/** A card's figure: the count, or on a progress card the count of the total (_9 z 14_). */
export function cardFigure(count: number, total: number | null): string {
  return total === null ? String(count) : `${count} z ${total}`
}

/**
 * The foot of a waiting card that counts something (`11b`): the nearest due day, else since when
 * the oldest waits, else nothing. A day that has passed is late.
 *
 * @param card.count At least 1; a card of 0 says `NOTHING_WAITS`.
 * @param at Now, whose Prague day is today.
 */
export function waitingMeta(
  card: { count: number; dueOn: Temporal.PlainDate | null; oldestAt: Temporal.Instant | null },
  at: Temporal.Instant,
): { isLate: boolean; text: string } | null {
  let today = inPrague(at).toPlainDate()
  if (card.dueOn !== null) {
    if (Temporal.PlainDate.compare(card.dueOn, today) < 0) {
      return { isLate: true, text: tied`termín ${dayMonth(card.dueOn)} už byl` }
    }
    let day = `${WEEKDAYS[card.dueOn.dayOfWeek - 1]} ${dayMonth(card.dueOn)}`
    let text = card.count > 1 ? tied`nejbližší termín ${day}` : tied`termín ${day}`
    return { isLate: false, text }
  }
  if (card.oldestAt === null) return null
  let waits = card.count > 1 ? 'nejdéle čeká' : 'čeká'
  let days = inPrague(card.oldestAt).toPlainDate().until(today).days
  if (days <= 0) return { isLate: false, text: tied`${waits} od ${clockTime(card.oldestAt)}` }
  return { isLate: false, text: tied`${waits} ${days} ${dayWord(days)}` }
}

/** When a kept answer was taken (`11b`): _stav v 9:40_, _stav včera v 18:05_, _stav 12. 12. v 18:05_. */
export function answerAge(takenAt: Temporal.Instant, at: Temporal.Instant): string {
  let day = inPrague(takenAt).toPlainDate()
  let today = inPrague(at).toPlainDate()
  let clock = clockTime(takenAt)
  if (day.equals(today)) return tied`stav v ${clock}`
  if (day.equals(today.subtract({ days: 1 }))) return tied`stav včera v ${clock}`
  return tied`stav ${dayMonth(day)} v ${clock}`
}
