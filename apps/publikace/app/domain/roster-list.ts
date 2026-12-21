/** The words of the roster's list (`16a`–`16d`) and of a change of the state (`16h`). */

import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'
import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'
import type { RosterState } from './roster.ts'
import { formatDate, now } from './time.ts'

export const ROSTER_TITLE = 'Redakce'
export const ROSTER_LEAD = tied`V soupisce najdete i lidi, kteří už v redakci nejsou.`
export const ADD_PERSON_LABEL = 'Přidat člověka'
export const ROSTER_MENU_LABEL = tied`Další akce se soupiskou`
export const IMPORT_PEOPLE_LABEL = tied`Převést lidi z tabulky`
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

/** `21. 12. 2026`, as every date of the app. */
export function formatPlainDate(day: Temporal.PlainDate): string {
  return `${day.day}. ${day.month}. ${day.year}`
}

/** The day in Prague now. */
export function today(): Temporal.PlainDate {
  return inPrague(now()).toPlainDate()
}

/** `Poslední změna 3. 12. 2026 · Marie Horáková`, the address where no name is known (`16f`). */
export function lastChangeLine(
  at: Temporal.Instant,
  by: { email: string; name: string | null },
): string {
  return `Poslední změna ${formatDate(at)} · ${by.name ?? by.email}`
}

/** What stands in place of the rows, and where its button leads. */
export type EmptyRoster = {
  action: 'add' | 'clear-search' | 'import' | 'settings' | 'show-former' | 'show-newsroom'
  label: string
  text: string | null
  title: string
}

/** `1 člověk`, `2 lidé`, `5 lidí`. */
function peopleCount(count: number): string {
  if (count === 1) return `1${NBSP}člověk`
  return `${count}${NBSP}${count < 5 ? 'lidé' : 'lidí'}`
}

const SHOW: Record<RosterState, Pick<EmptyRoster, 'action' | 'label'>> = {
  former: { action: 'show-former', label: 'Zobrazit mimo redakci' },
  newsroom: { action: 'show-newsroom', label: tied`Zobrazit v redakci` },
}

/** Nobody on the roster at all: the import comes first, since it brings the roles too (`16c`). */
export function emptyRoster({
  hasRoles,
  isAdmin,
}: {
  hasRoles: boolean
  isAdmin: boolean
}): EmptyRoster {
  if (hasRoles) {
    return {
      action: 'add',
      label: ADD_PERSON_LABEL,
      text: null,
      title: tied`V soupisce nikdo není`,
    }
  }
  let title = tied`V soupisce zatím nikdo není`
  return isAdmin
    ? {
        action: 'import',
        label: IMPORT_PEOPLE_LABEL,
        text: tied`Převeďte lidi z tabulky redakce. Převodem získáte i seznam rolí, který potřebujete k přidání člověka.`,
        title,
      }
    : {
        action: 'settings',
        label: 'Zobrazit správce',
        text: tied`Požádejte správce o převod lidí z tabulky redakce. Pak tu budete moct lidi přidávat a upravovat.`,
        title,
      }
}

/** A filter with nobody to show, with or without a search, though the roster has people (`16c`). */
export function emptyFilter(
  state: RosterState,
  query: string,
  counts: Record<RosterState, number>,
): EmptyRoster {
  let other: RosterState = state === 'newsroom' ? 'former' : 'newsroom'
  let count = counts[other]
  if (query !== '' && count === 0) {
    return {
      action: 'clear-search',
      label: 'Zrušit hledání',
      text: tied`Hledání „${query}“ neodpovídá žádné jméno, e-mail ani role.`,
      title: tied`Nikdo takový v soupisce není`,
    }
  }
  if (query !== '') {
    let verb = count >= 2 && count <= 4 ? 'odpovídají' : 'odpovídá'
    return {
      ...SHOW[other],
      text: tied`${STATE_LABELS[other]} ${verb} hledání „${query}“ ${peopleCount(count)}.`,
      title: `${STATE_LABELS[state]} nikdo takový není`,
    }
  }
  let verb = count >= 2 && count <= 4 ? 'jsou' : 'je'
  return {
    ...SHOW[other],
    text: state === 'newsroom' ? tied`Mimo redakci ${verb} ${peopleCount(count)}.` : null,
    title: `${STATE_LABELS[state]} nikdo není`,
  }
}

export function stateChangedToast(name: string, state: RosterState): string {
  return state === 'newsroom' ? tied`${name} je v redakci.` : tied`${name} je mimo redakci.`
}

export function personAddedToast(name: string): string {
  return tied`${name} je v soupisce.`
}

export const PERSON_SAVED_TOAST = 'Uloženo.'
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
