import { clockTime, inPrague } from '@vednemesicnik/server-kit/prague-time.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The words of the dashboard's source cards (`11a`–`11e`), through the copywriter (threads `wvvd857m`, `exuj0q9z`, `yqgvvpbs`, `hzbkfyno`, `c1yr0ll5`). */

/** The group of what waits for the person (product decision 9). */
export const WAITING_GROUP = 'Čeká na vás'

/** The group of how shared work goes. */
export const PROGRESS_GROUP = 'Jak postupuje práce'

/** Publikace's waiting cards: the source. */
export const PUBLIKACE_LABEL = 'Publikace'

/** Publikace's progress card: the source and the issue in progress. */
export const ISSUE_PROGRESS_LABEL = 'Publikace · rozpracované vydání'

/** What Publikace's progress card counts, under its figure. */
export const ISSUE_PROGRESS_TITLE = 'Články ve vydání'

/** The word after its figure, invariant whatever the number: Publikace's article state. */
export const ISSUE_PROGRESS_UNIT = 'schváleno'

/**
 * What Publikace's card for an editor-in-chief counts: whatever _Ke kontrole_ holds, a reply or a
 * consent whose archive failed, so not only replies.
 */
export const REVIEW_TITLE = 'Položky ke kontrole'

/** What Publikace's card for a proofreader counts: the articles nobody has taken yet. */
export const PROOFREADING_TITLE = 'Články ke korektuře'

/** Žádosti's cards: the source. */
export const ZADOSTI_LABEL = 'Žádosti'

/** What Žádosti's card counts, under its figure: the requests that wait for a decision. */
export const REQUESTS_TITLE = 'Žádosti o účet'

/** What Žádosti's card for the donations' group counts: the donors who wait for a confirmation. */
export const DONATIONS_TITLE = tied`Žádosti o potvrzení o daru`

/** What Žádosti's card for the editors-in-chief counts: who waits to be let into the newsroom. */
export const ENROLMENTS_TITLE = tied`Přihlášky do redakce`

/** What Žádosti's card for the leadership counts: who waits to be let into the association. */
export const MEMBERSHIPS_TITLE = tied`Přihlášky do spolku`

/** Schůzky's card: the source (copy thread `xpisjmu7`). */
export const SCHUZKY_LABEL = 'Schůzky'

/** What Schůzky's card counts, under its figure: meetings waiting for a vote or a date to pick. */
export const MEETINGS_TITLE = 'Schůzky k vyřízení'

/**
 * The foot a kind writes for its due day in place of _termín …_, for a source whose own words
 * give _termín_ another meaning.
 */
export type DueWords = {
  /** The day still to come, as _čt 10. 12._, whatever the count. */
  coming(day: string): string
  /** The day that has passed, as _10. 12._ */
  passed(day: string): string
}

/*
 * Schůzky's due day is the last day of voting, and its _termín_ is a proposed date: the foot says
 * when voting ends. The answer counts every meeting that waits, not how many vote, so one form
 * serves every count.
 */
export const VOTING_DUE: DueWords = {
  coming: (day) => tied`nejbližší konec hlasování ${day}`,
  passed: (day) => tied`hlasování skončilo ${day}`,
}

/** Úkoly's cards: the source. */
export const UKOLY_LABEL = 'Úkoly'

/** What Úkoly's card of the person's own work counts: the tasks they took on and have not finished. */
export const MY_TASKS_TITLE = 'Moje úkoly'

/** Its foot when none of those tasks has a deadline. */
export const MY_TASKS_FOOT = tied`bez termínu`

/** What Úkoly's other card counts: the tasks anybody on the person's boards may take. */
export const FREE_TASKS_TITLE = 'Volné úkoly'

/** Whose boards its count is of. */
export const FREE_TASKS_FOOT = tied`na vašich nástěnkách`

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
 * @param due The kind's own words for its due day, in place of _termín …_
 */
export function waitingMeta(
  card: { count: number; dueOn: Temporal.PlainDate | null; oldestAt: Temporal.Instant | null },
  at: Temporal.Instant,
  due?: DueWords,
): { isLate: boolean; text: string } | null {
  let today = inPrague(at).toPlainDate()
  if (card.dueOn !== null) {
    if (Temporal.PlainDate.compare(card.dueOn, today) < 0) {
      let passed = dayMonth(card.dueOn)
      return { isLate: true, text: due?.passed(passed) ?? tied`termín ${passed} už byl` }
    }
    let day = `${WEEKDAYS[card.dueOn.dayOfWeek - 1]} ${dayMonth(card.dueOn)}`
    if (due !== undefined) return { isLate: false, text: due.coming(day) }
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
