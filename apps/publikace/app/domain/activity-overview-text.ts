/** The words of _Kdo pokračuje_ (`18a`–`18e`) and of the warning over the roster (`18f`). */

import { keepOneLetterWords, NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ActivityReason } from './activity.ts'
import type { ActivityStep } from './activity-ladder.ts'
import type { ActivityFilter, WarnedPerson } from './activity-list.ts'
import type { OverviewEntry } from './activity-overview.ts'
import { FIRST_ROUND, roundAfter, roundAfterAnswer } from './activity-round.ts'
import { UNKNOWN_DAY } from './roster-list.ts'
import { formatPlainDate } from './time.ts'

/** A day that never breaks across lines, since most stand in a sentence or a narrow column. */
function dayText(date: Temporal.PlainDate): string {
  return formatPlainDate(date).replaceAll(' ', NBSP)
}

export const ACTIVITY_TITLE = 'Kdo pokračuje'
/** The way to the page: the first item of the roster's „⋯“ and the button of the warning (`18f`). */
export const SHOW_ACTIVITY_LABEL = 'Zobrazit, kdo pokračuje'
export const CONFIRM_ACTIVITY_LABEL = 'Zapsat, že pokračuje'
/** What a screen reader hears on the button of one row among many. */
export function confirmActivityName(name: string): string {
  return `${CONFIRM_ACTIVITY_LABEL}: ${name}`
}

export const ACTIVITY_LEAD = tied`Vždy 1.${NBSP}března a 1.${NBSP}září se Publikace e-\u2060mailem ptá, kdo s Vedneměsíčníkem pokračuje. Kdo neodpoví, bude mimo redakci nejdřív 84${NBSP}dní po odeslání dotazu.`
/** True before the round's e-mails leave at 9:00 too, so it says nothing of when anybody was asked. */
export function roundsLine(beginsOn: Temporal.PlainDate): string {
  return `Aktuální dotaz: ${dayText(beginsOn)} · Další dotaz: ${dayText(roundAfter(beginsOn))}`
}

export const ACTIVITY_FILTER_LABELS: Record<ActivityFilter, string> = {
  'not-asked': 'Bez dotazu',
  outside: 'Mimo redakci',
  staying: 'Pokračuje',
  unreachable: 'Nejde se zeptat',
  waiting: tied`Čeká se na odpověď`,
}

/** The paragraphs over the people of a filter. */
export function filterNotes(
  filter: ActivityFilter,
  beginsOn: Temporal.PlainDate,
): readonly string[] {
  switch (filter) {
    case 'waiting':
      return [
        tied`Publikace pozná jen odpověď potvrzenou tlačítkem na stránce z e-\u2060mailu. Když vám někdo e-\u2060mailem nebo osobně řekne, že pokračuje, zapište to tady. Jinak ho Publikace vyřadí z redakce.`,
        tied`Odchod označte v soupisce.`,
      ]
    case 'unreachable':
      return [
        tied`Zkontrolujte e-\u2060mail v soupisce nebo se zeptejte osobně. Pokud dotaz běží, zapište pokračování tady. Když se odeslání nepotvrdí, Publikace ho zkouší každý den znovu. Bez potvrzení o odeslání posledního upozornění nikoho nevyřadí.`,
      ]
    case 'staying':
      return [
        tied`Kdo potvrdí, že pokračuje, toho se Publikace znovu zeptá nejdřív ${dayText(roundAfterAnswer(beginsOn))}.`,
      ]
    case 'outside':
      return [
        tied`Kdo je mimo redakci bez odpovědi, může se vrátit odkazem z e-\u2060mailu do data uvedeného u jména. V soupisce ho můžete vrátit kdykoli.`,
      ]
    case 'not-asked':
      return [tied`Tady najdete lidi, které Publikace při tomto dotazu vynechala.`]
  }
}

/** The heads of the columns, which the phone writes beside each fact. */
export const LAST_EMAIL_LABEL = 'Poslední e-mail'
export const OUTSIDE_FROM_LABEL = 'Mimo redakci od'
export const WHY_LABEL = 'Proč'
export const WRITTEN_LABEL = 'Zapsáno'
export const RETURNS_UNTIL_LABEL = 'Návrat odkazem do'

const STEP_LABELS: Record<Exclude<ActivityStep, 'drop'>, string> = {
  'final-warning': 'Poslední upozornění',
  'first-reminder': 'První připomínka',
  question: 'Dotaz',
  'second-reminder': 'Druhá připomínka',
}

const REASONS: Record<ActivityReason, string> = {
  answered: tied`Odpověď na minulý dotaz`,
  came: tied`Příchod nebo návrat v posledním roce před dotazem nebo později`,
  contributed: 'Nedávný článek nebo díla',
}

/** One fact of a row: its first line, and a smaller one under it. */
export type ActivityFact = {
  /** The value is a day, whose digits line up with those of the other rows. */
  isDay?: true
  /** A step to take, which leads to the person's form. */
  mend?: string
  note?: string
  /** `urgent` waits on an editor, `quiet` is a word for what is not there. */
  tone?: 'quiet' | 'urgent'
  value: string
}

const QUIET_UNKNOWN: ActivityFact = { tone: 'quiet', value: UNKNOWN_DAY }

function dayFact(date: Temporal.PlainDate): ActivityFact {
  return { isDay: true, value: dayText(date) }
}

/** `18a`: the last e-mail, and the first day outside the newsroom. */
function waitingFacts(
  { begunOn, state }: OverviewEntry,
  current: Temporal.PlainDate,
): ActivityFact[] {
  if (state.kind !== 'waiting') {
    return [{ value: 'Dotaz zatím neodešel' }, QUIET_UNKNOWN]
  }
  let sentOn = dayText(state.last.on)
  let earlier = begunOn === null || begunOn.equals(current) ? null : dayText(begunOn)
  let isFixed = state.last.step === 'final-warning'
  return [
    {
      note: earlier === null ? sentOn : `${sentOn} · dotaz${NBSP}z${NBSP}${earlier}`,
      value: STEP_LABELS[state.last.step],
    },
    isFixed
      ? { ...dayFact(state.dropsFrom), tone: 'urgent' }
      : { ...dayFact(state.dropsFrom), note: 'nejdřív' },
  ]
}

/** `18b`: why nobody can be asked, with the step that mends it. */
function unreachableFacts({ roundId, state }: OverviewEntry): ActivityFact[] {
  if (state.kind === 'unconfirmed') {
    return [
      {
        mend: 'Zkontrolovat e-\u2060mail',
        note: `${STEP_LABELS[state.step]} se Publikace pokouší odeslat od ${dayText(state.triedSince)}.`,
        value: tied`Odeslání se nepotvrdilo`,
      },
    ]
  }
  return [
    {
      mend: 'Přidat e-\u2060mail',
      note:
        roundId === null
          ? tied`V redakci zůstává, dokud to v soupisce nezměníte.`
          : 'Dotaz stále běží.',
      value: 'Nemá e-\u2060mail',
    },
  ]
}

const ONLY_ON_ROSTER = tied`jen v soupisce`

/** `18c`: how they left, since when, and until when the link takes them back. */
function outsideFacts({ state }: OverviewEntry, today: Temporal.PlainDate): ActivityFact[] {
  if (state.kind !== 'dropped') {
    let since = state.kind === 'left' ? state.since : null
    return [
      { value: 'Odchod' },
      since === null ? QUIET_UNKNOWN : dayFact(since),
      { value: ONLY_ON_ROSTER },
    ]
  }
  let { isTold, outsideSince, returnsUntil } = state
  let isOver = Temporal.PlainDate.compare(returnsUntil, today) < 0
  let returning: ActivityFact = isOver ? { value: ONLY_ON_ROSTER } : dayFact(returnsUntil)
  if (!isTold) {
    returning = {
      note: tied`odeslání e-\u2060mailu s odkazem se nepotvrdilo`,
      value: ONLY_ON_ROSTER,
    }
  }
  return [{ value: tied`Bez odpovědi` }, dayFact(outsideSince), returning]
}

function notAskedFact({ state }: OverviewEntry, current: Temporal.PlainDate): ActivityFact {
  if (state.kind !== 'active') {
    return { value: `Další dotaz nejdřív ${dayText(roundAfter(current))}` }
  }
  return {
    value: state.reason === null ? 'Původní důvod už neplatí' : REASONS[state.reason],
  }
}

/** The labels of a filter's facts, in the order `activityFacts()` gives them. */
export const FACT_LABELS: Record<ActivityFilter, readonly string[]> = {
  'not-asked': [WHY_LABEL],
  outside: [WHY_LABEL, OUTSIDE_FROM_LABEL, RETURNS_UNTIL_LABEL],
  staying: [WRITTEN_LABEL],
  unreachable: [WHY_LABEL],
  waiting: [LAST_EMAIL_LABEL, OUTSIDE_FROM_LABEL],
}

/** What a person's row says under the filter, in the round that begins on `current`. */
export function activityFacts(
  entry: OverviewEntry,
  {
    current,
    filter,
    today,
  }: {
    current: Temporal.PlainDate
    filter: ActivityFilter
    today: Temporal.PlainDate
  },
): ActivityFact[] {
  switch (filter) {
    case 'waiting':
      return waitingFacts(entry, current)
    case 'unreachable':
      return unreachableFacts(entry)
    case 'staying':
      return [
        entry.state.kind === 'staying'
          ? dayFact(entry.state.since)
          : { value: tied`zpátky v redakci` },
      ]
    case 'outside':
      return outsideFacts(entry, today)
    case 'not-asked':
      return [notAskedFact(entry, current)]
  }
}

type Empty = { text: string | null; title: string }

/** Before the app has asked in any round (`18e`). */
export const NOT_ASKED_YET: Empty = {
  text: tied`První rozesílání je naplánované na ${dayText(FIRST_ROUND)} v 9:00. Do té doby zkontrolujte, že lidé v redakci mají v soupisce e-\u2060mail.`,
  title: 'První dotaz se teprve chystá',
}
export const OPEN_ROSTER_LABEL = 'Otevřít soupisku'

/** A filter with nobody in it (`18e`). */
export const EMPTY_FILTERS: Record<ActivityFilter, Empty> = {
  'not-asked': { text: null, title: 'Nikoho Publikace nevynechala' },
  outside: { text: null, title: tied`Nikdo tu není mimo redakci` },
  staying: { text: null, title: 'Zatím nikdo nepotvrdil pokračování' },
  unreachable: { text: null, title: 'Nikdo tu není' },
  waiting: {
    text: tied`Odpovědi najdete pod filtry Pokračuje a Mimo redakci.`,
    title: tied`Na žádnou odpověď se nečeká`,
  },
}

/** The names as they were typed, the app's _a_ kept with the last one. */
function listNames(warned: readonly WarnedPerson[]): string {
  return new Intl.ListFormat('cs')
    .formatToParts(warned.map(({ name }) => name))
    .map(({ type, value }) => (type === 'literal' ? keepOneLetterWords(value) : value))
    .join('')
}

/** Over the roster while a final warning runs (`18f`), with the names of up to three people. */
export function activityWarning(warned: readonly WarnedPerson[]): { text: string; title: string } {
  let count = warned.length
  let first = dayText(warned[0]!.dropsFrom)
  let names = listNames(warned)
  let people =
    count === 1
      ? `bude 1${NBSP}člověk`
      : count < 5
        ? `budou ${count}${NBSP}lidé`
        : `bude ${count}${NBSP}lidí`
  let when =
    count === 1
      ? `${names} od ${first}.`
      : count <= 3
        ? `${names}. Nejbližší termín je ${first}.`
        : `Nejdřív od ${first}.`
  return {
    text: `${when} ${tied`Když vám někdo na dotaz odpoví e-\u2060mailem nebo osobně, že pokračuje, zapište to ručně, jinak o tom Publikace neví.`}`,
    title: `Pokud neodpoví, ${people} mimo redakci`,
  }
}

/** `beginsOn` is the first day of the round the answer ended. */
export function activityConfirmedToast(name: string, beginsOn: Temporal.PlainDate): string {
  return `${name} pokračuje. ${tied`Další dotaz přijde na řadu nejdřív ${dayText(roundAfterAnswer(beginsOn))}.`}`
}
export function activityReopenedToast(name: string, filter: ActivityFilter): string {
  return `${name} je znovu ve skupině ${ACTIVITY_FILTER_LABELS[filter]}.`
}
export function activityOutsideToast(name: string): string {
  return tied`${name} už je mimo redakci. V soupisce zvolte Vrátit do redakce.`
}
export const ACTIVITY_OVER_TOAST = 'Dotaz mezitím skončil. Není co zapsat.'
export const ACTIVITY_CHANGED_TOAST = tied`Stav se mezitím změnil. Zápis už nejde vrátit.`
