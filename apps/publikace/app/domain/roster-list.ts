/** The words of the roster's list (`16a`–`16d`) and of a change of the state (`16h`). */

import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'
import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'
import { isOnWeb, type RosterFilter, type RosterPerson, type RosterState } from './roster.ts'
import { formatDate, now } from './time.ts'

export const ROSTER_TITLE = 'Redakce'
/** The web's page that shows the people of the newsroom by their roles. */
export const EDITORIAL_BOARD_URL = 'https://vednemesicnik.cz/editorial-board'
/** The lead, whose `link` in the middle opens `EDITORIAL_BOARD_URL`. */
export const ROSTER_LEAD = {
  after: tied` se u každé role zobrazují jen jména lidí v redakci. Kdo nemá roli, na webu není. Změny se na webu projeví do hodiny.`,
  before: tied`V soupisce najdete i lidi, kteří už v redakci nejsou. Na `,
  link: tied`stránce redakce na webu`,
}
export const ADD_PERSON_LABEL = 'Přidat člověka'
/** The way to the first role, on the empty roster and on the page of the roles (`16c`, `17a`). */
export const ADD_ROLE_LABEL = tied`Přidat roli`
export const ROSTER_MENU_LABEL = tied`Další akce se soupiskou`
export const SEARCH_LABEL = tied`Hledat v soupisce`
export const SEARCH_PLACEHOLDER = 'Jméno, e-mail nebo role'

/** The two states as every screen writes them. */
export const STATE_LABELS: Record<RosterState, string> = {
  former: 'Mimo redakci',
  newsroom: tied`V redakci`,
}

/** The table's name for a screen reader, and the head of its column of dates. */
export const TABLE_LABELS: Record<RosterState, string> = {
  former: 'Lidé mimo redakci',
  newsroom: tied`Lidé v redakci`,
}
export const SINCE_LABELS: Record<RosterState, string> = {
  former: 'Mimo redakci od',
  newsroom: tied`V redakci od`,
}

/* What the roster does not know has a word of its own (`16b`). */
export const NO_ROLES = 'bez role'
export const NO_EMAILS = 'bez e-mailu'
export const UNKNOWN_DAY = 'není známo'
/** Under `NO_ROLES` of a person in the newsroom, the only one there whom the web leaves out. */
export const NOT_ON_WEB = tied`na webu není`

export const EDIT_PERSON_LABEL = 'Upravit…'
export const REMOVE_PERSON_LABEL = tied`Odebrat ze soupisky…`
/** The item that moves a person out of the state they are in. */
export const LEAVE_LABELS: Record<RosterState, string> = {
  former: tied`Vrátit do redakce`,
  newsroom: 'Označit jako mimo redakci',
}

export function personMenuLabel(name: string): string {
  return tied`Další akce ${name}`
}

/** The day in Prague now. */
export function today(): Temporal.PlainDate {
  return inPrague(now()).toPlainDate()
}

/**
 * `Poslední změna 3. 12. 2026 · Marie Horáková`, the address where no name is known (`16f`), and
 * the day alone where no editor made the change or the one who did was erased.
 */
export function lastChangeLine(
  at: Temporal.Instant,
  by: { email: string; name: string | null } | null,
): string {
  let day = `Poslední změna ${formatDate(at)}`
  return by === null ? day : `${day} · ${by.name ?? by.email}`
}

/** Why the web does not show the person, beside their state in the form (`16f`). */
export function offWebNote(person: Pick<RosterPerson, 'isInNewsroom' | 'roles'>): string | null {
  if (isOnWeb(person)) return null
  return person.isInNewsroom
    ? tied`Bez role se jméno na webu nezveřejňuje.`
    : tied`Jména lidí mimo redakci se na webu nezveřejňují.`
}

/** The three filters in their order, and what each is called. */
export const FILTERS: readonly RosterFilter[] = ['newsroom', 'former', 'suggested']
export const FILTER_LABELS: Record<RosterFilter, string> = { ...STATE_LABELS, suggested: 'Návrhy' }

export type EmptyRosterAction = {
  action:
    | 'add'
    | 'add-role'
    | 'clear-search'
    | 'settings'
    | 'show-former'
    | 'show-newsroom'
    | 'show-suggested'
  label: string
}

/** What stands in place of the rows, and where its buttons lead. */
export type EmptyRoster = {
  actions: readonly EmptyRosterAction[]
  text: string | null
  title: string
}

/** `1 člověk`, `2 lidé`, `5 lidí`. */
export function peopleCount(count: number): string {
  if (count === 1) return `1${NBSP}člověk`
  return `${count}${NBSP}${count < 5 ? 'lidé' : 'lidí'}`
}

/** `1 návrh`, `2 návrhy`, `5 návrhů`. */
function suggestionCount(count: number): string {
  if (count === 1) return `1${NBSP}návrh`
  return `${count}${NBSP}${count < 5 ? 'návrhy' : 'návrhů'}`
}

const SHOW: Record<RosterFilter, EmptyRosterAction> = {
  former: { action: 'show-former', label: 'Zobrazit mimo redakci' },
  newsroom: { action: 'show-newsroom', label: tied`Zobrazit v redakci` },
  suggested: { action: 'show-suggested', label: 'Zobrazit návrhy' },
}

/** Nobody on the roster at all: without a role, the first one has to come before anybody (`16c`). */
export function emptyRoster({
  hasRoles,
  hasSuggestions,
  isAdmin,
}: {
  hasRoles: boolean
  hasSuggestions: boolean
  isAdmin: boolean
}): EmptyRoster {
  let title = tied`V soupisce nikdo není`
  if (hasRoles) {
    return {
      actions: [
        { action: 'add', label: ADD_PERSON_LABEL },
        ...(hasSuggestions ? [SHOW.suggested] : []),
      ],
      text: null,
      title,
    }
  }
  return isAdmin
    ? {
        actions: [{ action: 'add-role', label: ADD_ROLE_LABEL }],
        text: tied`K přidání člověka je potřeba aspoň jedna role.`,
        title,
      }
    : {
        actions: [{ action: 'settings', label: 'Zobrazit správce' }],
        text: tied`Člověka půjde přidat, až bude v Publikaci aspoň jedna role. Role přidává správce.`,
        title,
      }
}

/** A filter with nobody to show, with or without a search (`16c`, `16n`). */
export function emptyFilter(
  filter: RosterFilter,
  query: string,
  counts: Record<RosterFilter, number>,
): EmptyRoster {
  if (query !== '') return emptySearch(filter, query, counts)
  if (filter === 'suggested') {
    return {
      actions: [],
      text: tied`Návrhy vznikají z e-mailových adres autorů článků a poskytovatelů obrazových děl za posledních 12 měsíců. Podle adresy může Publikace navrhnout nového člověka nebo návrat někoho, kdo je mimo redakci.`,
      title: 'Žádný návrh nečeká',
    }
  }
  let other: RosterState = filter === 'newsroom' ? 'former' : 'newsroom'
  let count = counts[other]
  let verb = isFew(count) ? 'jsou' : 'je'
  return {
    actions: [SHOW[other]],
    text: filter === 'newsroom' ? tied`Mimo redakci ${verb} ${peopleCount(count)}.` : null,
    title: `${STATE_LABELS[filter]} nikdo není`,
  }
}

/** Whom the search finds elsewhere, a sentence and a button for each filter that has somebody. */
function emptySearch(
  filter: RosterFilter,
  query: string,
  counts: Record<RosterFilter, number>,
): EmptyRoster {
  let others = FILTERS.filter((other) => other !== filter && counts[other] > 0)
  if (others.length === 0) {
    return {
      actions: [{ action: 'clear-search', label: 'Zrušit hledání' }],
      text: tied`Hledání „${query}“ neodpovídá žádné jméno, e-mail ani role.`,
      title: tied`Nikdo takový v soupisce není`,
    }
  }
  let sentences = others.map((other, index) => {
    let count = counts[other]
    let verb = isFew(count) ? 'odpovídají' : 'odpovídá'
    if (other === 'suggested') {
      return index === 0
        ? tied`Hledání „${query}“ ${verb} ${suggestionCount(count)}.`
        : tied`Hledání ${verb} i ${suggestionCount(count)}.`
    }
    return index === 0
      ? tied`${STATE_LABELS[other]} ${verb} hledání „${query}“ ${peopleCount(count)}.`
      : `${STATE_LABELS[other]} ${verb} ${peopleCount(count)}.`
  })
  return {
    actions: others.map((other) => SHOW[other]),
    text: sentences.join(' '),
    title:
      filter === 'suggested'
        ? 'Žádný návrh neodpovídá hledání'
        : `${STATE_LABELS[filter]} nikdo takový není`,
  }
}

/**
 * What a screen reader hears once the list follows the search (`16c`): how many the filter shows on
 * all its pages, or where else the search finds somebody. The number comes first and the search is
 * not repeated, since the next letter cuts the sentence off.
 */
export function searchResultText(
  filter: RosterFilter,
  query: string,
  counts: Record<RosterFilter, number>,
): string {
  if (counts[filter] > 0) {
    if (filter === 'suggested') return `${suggestionCount(counts.suggested)}.`
    let where = filter === 'newsroom' ? tied`v redakci` : 'mimo redakci'
    return `${peopleCount(counts[filter])} ${where}.`
  }
  if (query === '') return `${emptyFilter(filter, query, counts).title}.`
  let elsewhere = FILTERS.filter((other) => counts[other] > 0).map((other) =>
    other === 'suggested'
      ? `${suggestionCount(counts.suggested)}.`
      : `${STATE_LABELS[other]} ${peopleCount(counts[other])}.`,
  )
  let nobody = tied`Nikdo takový v soupisce není.`
  if (filter === 'suggested') {
    return ['Žádný návrh.', ...(elsewhere.length === 0 ? [nobody] : elsewhere)].join(' ')
  }
  return elsewhere.length === 0
    ? nobody
    : [`${STATE_LABELS[filter]} nikdo.`, ...elsewhere].join(' ')
}

function isFew(count: number): boolean {
  return count >= 2 && count <= 4
}

const SHOWN_SOON = tied`Jméno se na webu zobrazí do hodiny.`

/** With what the change does on the web, where only a person with a role stands. */
export function stateChangedToast(name: string, state: RosterState, hasRoles: boolean): string {
  if (state === 'former') {
    let left = tied`${name} je mimo redakci.`
    return hasRoles ? tied`${left} Jméno z webu zmizí do hodiny.` : left
  }
  let back = tied`${name} je v redakci.`
  return hasRoles
    ? `${back} ${SHOWN_SOON}`
    : tied`${back} Aby se jméno zobrazilo na webu, přidejte roli.`
}

export function personAddedToast(name: string): string {
  return tied`${name} je v soupisce. ${SHOWN_SOON}`
}

export const PERSON_SAVED_TOAST = 'Uloženo.'
/** The first role of a person in the newsroom, with which the web starts to show them (`16f`). */
export const FIRST_ROLE_SAVED_TOAST = `${PERSON_SAVED_TOAST} ${SHOWN_SOON}`
export const PERSON_CHANGED_TOAST = tied`Záznam se mezitím změnil. Vaše změny se neuložily.`
export const PERSON_GONE_TOAST = tied`Záznam už v soupisce není.`
export const PERSON_GONE_UNSAVED_TOAST = tied`Záznam už v soupisce není. Vaše změny se neuložily.`

export const REMOVE_PERSON_TITLE = tied`Odebrat člověka ze soupisky?`
export const REMOVE_PERSON_CONFIRM_LABEL = 'Odebrat'
/** `16i`: first the way for whoever only leaves, then what the erasure takes and what it leaves. */
export const REMOVE_PERSON_TEXT: readonly string[] = [
  tied`Pokud člověk v redakci jen končí, zvolte místo odebrání v nabídce „⋯“ u jména možnost Označit jako mimo redakci.`,
  tied`Záznam odeberte jen na žádost o výmaz údajů. Ze soupisky se trvale smažou všechny údaje o tomto člověku. Jméno u článků a děl zůstane. V zálohách údaje ještě nějakou dobu zůstanou.`,
]
/** The last paragraph for a person the web shows. */
export const REMOVE_PERSON_WEB_TEXT = tied`Jméno ze stránky redakce na webu zmizí do hodiny.`
