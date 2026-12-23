/** The roles of the newsroom with who has them (`17a`), and the words of the page and its dialogs. */

import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'
import { peopleCount } from './roster-list.ts'
import { byLastWord, type RosterPerson, type RosterRole } from './roster.ts'

/** Who has a role, by the state, each in the roster's order. */
export type RoleHolders = { former: RosterPerson[]; newsroom: RosterPerson[] }

export type HeldRole = RosterRole & { holders: RoleHolders }

export function withHolders(role: RosterRole, people: readonly RosterPerson[]): HeldRole {
  let holders = people
    .filter((person) => person.roles.some(({ id }) => id === role.id))
    .toSorted(byLastWord)
  return {
    ...role,
    holders: {
      former: holders.filter((person) => !person.isInNewsroom),
      newsroom: holders.filter((person) => person.isInNewsroom),
    },
  }
}

export function holderCount({ former, newsroom }: RoleHolders): number {
  return former.length + newsroom.length
}

export const ROLES_TITLE = tied`Role redakce`
export const MANAGE_ROLES_LABEL = 'Spravovat role'
/** The lead, whose `link` in the middle opens `EDITORIAL_BOARD_URL`. */
export const ROLES_LEAD = {
  after: tied` i při výběru rolí platí stejné pořadí jako tady. Na webu se zobrazí jen role, kterou má někdo v redakci. Změny se na webu projeví do hodiny.`,
  before: tied`Na `,
  link: tied`stránce redakce na webu`,
}
export const ROLES_LIST_TITLE = 'Seznam rolí'

/** Before the first role and after the last one is removed (`17a`). */
export const NO_ROLES_TITLE = tied`Žádná role tu není`
export const NO_ROLES_TEXT = tied`Než do soupisky někoho přidáte, přidejte aspoň jednu roli. Začněte třeba rolí Redaktorka/redaktor.`

/** The heading on the web, or that the web shows none while nobody in the newsroom has the role. */
export function webLabelLine({ holders, webLabel }: HeldRole): string {
  return holders.newsroom.length > 0
    ? tied`Na webu: ${webLabel}`
    : tied`Na webu není · označení „${webLabel}“`
}

export const NOBODY_HAS_IT = tied`nikdo ji nemá`
/** `4 v redakci` and `9 mimo redakci`, each the text of a link. */
export const HOLDER_COUNTS: Record<keyof RoleHolders, (count: number) => string> = {
  former: (count) => tied`${count} mimo redakci`,
  newsroom: (count) => tied`${count} v redakci`,
}

export function roleMenuLabel(name: string): string {
  return tied`Další akce pro roli ${name}`
}
export const EDIT_ROLE_LABEL = 'Upravit…'
export const REMOVE_ROLE_LABEL = 'Odebrat…'

/** Over the form of a role somebody has, `null` for one nobody has (`17c`). */
export function renameNote(count: number): string | null {
  if (count === 0) return null
  let verb = count >= 2 && count <= 4 ? 'mají' : 'má'
  let whom = count === 1 ? 'mu' : 'jim'
  return tied`Roli ${verb} ${peopleCount(count)}. Zůstane ${whom} i pod novým názvem.`
}

function sharedLabelSentence(webLabel: string, other: string): string {
  return tied`Označení „${webLabel}“ má i role ${other}.`
}

/** `sharedWith` is the first other role under the same heading on the web. */
export function roleAddedToast(
  role: { name: string; webLabel: string },
  sharedWith: string | null,
): string {
  let added = tied`Role ${role.name} je na konci seznamu. Na webu se zobrazí, až ji bude mít někdo v redakci.`
  return sharedWith === null ? added : `${added} ${sharedLabelSentence(role.webLabel, sharedWith)}`
}

export function roleSavedToast(webLabel: string, sharedWith: string | null): string {
  return sharedWith === null ? 'Uloženo.' : `Uloženo. ${sharedLabelSentence(webLabel, sharedWith)}`
}

/** What somebody else changed since the form was drawn: the name, or only the heading. */
export function roleChangedToast(
  seen: { name: string },
  present: { name: string; webLabel: string },
): string {
  return present.name === seen.name
    ? tied`Označení role ${present.name} na webu se mezitím změnilo. Vaše změny se neuložily.`
    : tied`Role se mezitím přejmenovala na „${present.name}“. Vaše změny se neuložily.`
}

/** The order mode shows the roles as they are now (`17b`). */
export const ORDER_CHANGED_TOAST = tied`Pořadí rolí se mezitím změnilo. Přesun se neuložil. V seznamu je teď nové pořadí.`

export const ROLE_GONE_TOAST = tied`Role už v seznamu není.`
export const ROLE_GONE_UNSAVED_TOAST = tied`Role už v seznamu není. Vaše změny se neuložily.`

export function roleRemovedToast(name: string): string {
  return tied`Role ${name} byla odebrána.`
}

export const REMOVE_ROLE_TITLE = 'Odebrat roli?'
export const REMOVE_ROLE_CONFIRM_LABEL = 'Odebrat'

/** What the removal of a role nobody has takes with it, a paragraph each (`17d`). */
export function removeRoleTexts({
  isLast,
  isPreselectedForArticles,
}: {
  isLast: boolean
  isPreselectedForArticles: boolean
}): string[] {
  let texts = [
    tied`Nikdo ji nemá. Zmizí ze seznamu i z výběru rolí. Když ji budete znovu potřebovat, přidáte ji ručně.`,
  ]
  if (isPreselectedForArticles) {
    texts.push(
      tied`Při přidávání nového člověka z návrhu s článkem je tato role předem vybraná. Po odebrání nebude předem vybraná žádná role.`,
    )
  }
  if (isLast) {
    texts.push(
      tied`Je to poslední role. Dokud v seznamu nebude aspoň jedna role, nepůjde do soupisky nikoho přidat a návrhy se nezobrazí.`,
    )
  }
  return texts
}

export const HELD_ROLE_TITLE = tied`Roli zatím nejde odebrat`
/** The first line for whoever sent the removal while nobody had the role yet. */
export const HELD_MEANWHILE_TEXT = tied`Roli mezitím někdo dostal, takže se neodebrala.`
export const RENAME_INSTEAD_TEXT = tied`Pokud chcete změnit jen název, roli upravte. Lidem zůstane.`
export const SHOW_HOLDERS_LABEL = tied`Zobrazit lidi v soupisce`

export function heldRoleText(count: number): string {
  return count === 1
    ? tied`Nejdřív tomuto člověku změňte roli v soupisce.`
    : tied`Nejdřív těmto lidem změňte roli v soupisce.`
}

const SHOWN_NAMES = 5

/** The names, five and the number of the rest once at least two would be left out. */
export function holderNames(people: readonly { name: string }[]): string {
  let names = people.map(({ name }) => name)
  let isWhole = names.length <= SHOWN_NAMES + 1
  let shown = isWhole ? names.slice(0, -1) : names.slice(0, SHOWN_NAMES)
  let rest = names.length - shown.length
  let last = isWhole ? names.at(-1) : `${rest < 5 ? 'další' : 'dalších'}${NBSP}${rest}`
  return shown.length === 0 ? (last ?? '') : `${shown.join(', ')} a${NBSP}${last}`
}
