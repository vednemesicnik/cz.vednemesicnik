/**
 * The words of the proposals for the roster: their cards (`16l`, `16m`, `16t`, `16u`), the dialogs
 * (`16p`, `16q`, `16v`) and the dismissal (`16r`).
 */

import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'

import { artworksCount } from './artwork.ts'
import {
  LEAVE_LABELS,
  NO_EMAILS,
  NO_ROLES,
  peopleCount,
  STATE_LABELS,
  UNKNOWN_DAY,
} from './roster-list.ts'
import type { RosterPerson, RosterRole } from './roster.ts'
import type { Contribution, Suggestion } from './suggestions.ts'
import { formatDate, formatPlainDate } from './time.ts'

export const SUGGESTIONS_LEAD = tied`U těchto článků a obrazových děl z posledních 12 měsíců jsou adresy, které nemá v soupisce nikdo z redakce. Po přidání nebo návratu se jméno do hodiny zobrazí na webu jen u lidí s rolí.`
/** The cards' name for a screen reader. */
export const SUGGESTIONS_LABEL = tied`Návrhy do soupisky`

export const CONFIRM_LABEL = 'Přidat nového člověka…'
export const ASSIGN_LABEL = 'Přidat e-mail někomu ze soupisky…'
export const DISMISS_LABEL = 'Vyřadit návrh'
export const DISMISSED_LABEL = 'Vyřazeno'
export const RETURN_LABEL = LEAVE_LABELS.former
/** Where the editor first says who of more people returns. */
export const CHOOSE_RETURN_LABEL = `${RETURN_LABEL}…`
/** On the dismissed card of a return, where _Vrátit_ alone could mean the person (`16w`). */
export const UNDO_RETURN_DISMISSAL_LABEL = 'Vrátit návrh'

export const OTHER_NAMES_LABEL = tied`Další jména u stejné adresy`
export const NAMESAKES_LABEL = tied`Stejné jméno v soupisce`

export const FORMER_HOLDERS_LABEL = tied`Stejná adresa v soupisce`

/** `isSinceLeaving` where one known day decided that they propose anybody (`16t`). */
export function contributionsLabel(count: number, isSinceLeaving = false): string {
  let label = count === 1 ? 'Příspěvek' : 'Příspěvky'
  return isSinceLeaving ? tied`${label} po odchodu` : label
}

/** Over the names the address came with when none of them is the one on the roster (`16u`). */
export function sentNamesLabel(names: number, contributions: number): string {
  let label = names === 1 ? 'Jméno' : 'Jména'
  return tied`${label} u ${contributions === 1 ? 'příspěvku' : 'příspěvků'}`
}

export function otherEmailsLabel(count: number): string {
  return count === 1 ? 'Další e-mail' : 'Další e-maily'
}

export function leftOnText({ leftOn }: Pick<RosterPerson, 'leftOn'>): string {
  return leftOn === null ? UNKNOWN_DAY : formatPlainDate(leftOn)
}

/** `Lucie Benešová · mimo redakci od 30. 6. 2026`. */
export function formerHolderLine({ leftOn, name }: RosterPerson): string {
  return `${name} · mimo redakci${leftOn === null ? '' : tied` od ${formatPlainDate(leftOn)}`}`
}

/** `Článek · VDM_2027_1 · 20. 12. 2026`, `Obrazová díla · 4 díla · VDM_2027_1 · 18. 12. 2026`. */
export function contributionLine(contribution: Contribution): string {
  let what =
    contribution.kind === 'article'
      ? 'Článek'
      : `Obrazová díla · ${artworksCount(contribution.count)}`
  return `${what} · ${contribution.issueName} · ${formatDate(contribution.at)}`
}

const SHOWN_SIGNATURES = 3

/** Whom the artworks are signed by: another name than the sender's may be the artist. */
export function signaturesLine(signatures: readonly string[]): string {
  if (signatures.length === 0) return tied`Jména v podpisu děl: neuvedena`
  let shown = signatures.slice(0, SHOWN_SIGNATURES).join(', ')
  let rest = signatures.length - SHOWN_SIGNATURES
  return tied`Jména v podpisu děl: ${shown}${rest > 0 ? tied` a další${NBSP}${rest}` : ''}`
}

/** The line over the older contributions; there are always two of them at least (`16m`). */
export function moreContributionsLabel(count: number): string {
  return count < 5 ? `Další${NBSP}${count} příspěvky` : `Dalších${NBSP}${count} příspěvků`
}

/** `Barbora Šimková · mimo redakci`. */
export function namesakeLine({ isInNewsroom, name }: RosterPerson): string {
  return `${name} · ${isInNewsroom ? tied`v redakci` : 'mimo redakci'}`
}

export function rolesLine(roles: readonly RosterRole[]): string {
  return roles.length === 0 ? NO_ROLES : roles.map(({ name }) => name).join(', ')
}

/** Shown in place of an address where a person has none. */
export { NO_EMAILS }

/* `16p` */

export const CONFIRM_TITLE = 'Přidat nového člověka'
export const CONFIRM_SUBMIT_LABEL = tied`Přidat a zveřejnit jméno`
export const CONFIRM_PENDING_LABEL = 'Přidává se člověk…'
/** What the confirmation does on the web, its `link` opening `EDITORIAL_BOARD_URL`. */
export const CONFIRM_LEAD = {
  after: '.',
  before: tied`Přidáním člověka do redakce zveřejníte jeho jméno. Do hodiny se zobrazí na `,
  link: tied`stránce redakce na webu`,
}

/** The sheet's role of whoever writes, which an article speaks for. */
export const WRITER_ROLE_NAME = 'Redaktorka/redaktor'

/** What the contributions say of the roles, before the hint of every form; `null` for an article. */
export function roleNote({ kinds }: Pick<Suggestion, 'kinds'>): string | null {
  if (!kinds.includes('artworks')) return null
  return kinds.includes('article')
    ? tied`U této adresy jsou i obrazová díla. Pokud je tento člověk vytváří, vyberte i odpovídající roli.`
    : tied`Vyberte roli podle toho, co člověk v redakci dělá. Díla může poskytovat i někdo, kdo je nevytvořil.`
}

/** What to do about the other names of the address, which is proposed once only. */
export function otherNamesNote(otherNames: readonly string[]): string | null {
  if (otherNames.length === 0) return null
  return otherNames.length === 1
    ? tied`U stejné adresy je i jméno ${otherNames[0]!}. Pokud adresu sdílí dva lidé, přidejte druhého zvlášť. Z této adresy už další návrh nevznikne.`
    : tied`U stejné adresy jsou i jména ${otherNames.join(', ')}. Pokud adresu sdílí víc lidí, přidejte ostatní zvlášť. Z této adresy už další návrh nevznikne.`
}

/** Who has the address already, so nobody adds a second record of the person who returns (`16v`). */
export function formerHoldersNote({
  formerHolders,
}: Pick<Suggestion, 'formerHolders'>): string | null {
  let names = formerHolders.map(({ name }) => name)
  let last = names.pop()
  if (last === undefined) return null
  let who =
    names.length === 0
      ? tied`Stejnou adresu už má v soupisce ${last} (mimo redakci).`
      : tied`Stejnou adresu už mají v soupisce ${names.join(', ')} a ${last}. Všichni jsou mimo redakci.`
  return tied`${who} Přidejte jen někoho jiného, kdo tuto adresu sdílí.`
}

/* `16v` */

/** Around the address, and around the `link` to `EDITORIAL_BOARD_URL`. */
export const RETURN_TEXT = {
  after: '.',
  afterEmail: tied` má v soupisce víc lidí mimo redakci. Vyberte, koho chcete vrátit. Ostatní zůstanou mimo redakci. Pokud má vybraný člověk roli, jeho jméno se do hodiny zobrazí na `,
  before: 'Adresu ',
  link: tied`stránce redakce na webu`,
}
export const RETURN_PENDING_LABEL = tied`Vrací se do redakce…`
export const RETURNING_LEGEND = 'Kdo se vrací'
export const NOBODY_RETURNS_MESSAGE = 'Vyberte, kdo se vrací.'

/** `Mimo redakci od 30. 6. 2026`, under the name of whoever may return. */
export function outsideSinceLine({ leftOn }: Pick<RosterPerson, 'leftOn'>): string {
  return leftOn === null
    ? `${STATE_LABELS.former} (datum odchodu není známo)`
    : tied`${STATE_LABELS.former} od ${formatPlainDate(leftOn)}`
}

/* `16q` */

export const ASSIGN_TITLE = 'Přidat e-mail někomu ze soupisky'
export const ASSIGN_SUBMIT_LABEL = 'Přidat e-mail'
export const ASSIGN_PENDING_LABEL = 'Přidává se e-mail…'
/** Around the address. */
export const ASSIGN_TEXT = {
  after: tied`. Role ani stav se nezmění.`,
  before: tied`Vyberte, komu v soupisce přidat adresu `,
}
export const FIND_LABEL = tied`Najít v soupisce`
export const FIND_HINT = 'Jméno, e-mail nebo role'
export const PERSON_LEGEND = tied`Člověk v soupisce`
/** `isAnybodyLeftOut` when the list leaves out whoever has the address already. */
export function nobodyFoundText(isAnybodyLeftOut: boolean): string {
  return isAnybodyLeftOut
    ? tied`Nikdo další takový v soupisce není.`
    : tied`Nikdo takový v soupisce není.`
}
export const NO_PERSON_MESSAGE = 'Vyberte člověka, kterému adresa patří.'

/** How many more people the search finds than the dialog lists. */
export function moreFoundText(count: number): string {
  let more =
    count >= 2 && count <= 4
      ? 'odpovídají další'
      : count === 1
        ? 'odpovídá další'
        : 'odpovídá dalších'
  return tied`Hledání ${more} ${peopleCount(count)}. Doplňte jméno nebo e-mail.`
}

/** With the card that waits for the person's return, when the address now proposes it (`16v`). */
export function addressAssignedToast(
  { isInNewsroom, isReturn, name }: { isInNewsroom: boolean; isReturn: boolean; name: string },
  email: string,
): string {
  let assigned = tied`${name} má teď v soupisce adresu ${email}.`
  if (isInNewsroom) return assigned
  let outside = `${assigned} Zůstává mimo redakci.`
  return isReturn ? tied`${outside} Návrat můžete potvrdit na kartě.` : outside
}

/* `16r` */

/** What a dismissal holds for, and how long: nothing else in the app says it. */
export function dismissedToast({ kinds }: Pick<Suggestion, 'kinds'>): string {
  let next = kinds.length > 1 ? 'Další příspěvek' : KIND_NEXT[kinds[0] ?? 'article']
  return tied`Návrh je vyřazený. ${next} z této adresy ho 12 měsíců neobnoví.`
}

const KIND_NEXT = { article: 'Další článek', artworks: 'Další obrazová díla' }

export const SUGGESTION_BACK_TOAST = tied`Návrh je zpátky.`
export const SUGGESTION_GONE_TOAST = tied`Návrh už tu není.`
const NOT_SAVED = tied`Vaše změny se neuložily.`

/** Why a dialog closed with nothing written, or could not open at all when `isSaving` is not. */
export function notWaitingToast(
  standing: { kind: 'dismissed' | 'gone' } | { kind: 'taken'; name: string },
  isSaving: boolean,
): string {
  if (!isSaving) return SUGGESTION_GONE_TOAST
  switch (standing.kind) {
    case 'taken':
      return tied`Adresu už má v soupisce ${standing.name}. ${NOT_SAVED}`
    case 'dismissed':
      return tied`Návrh mezitím někdo vyřadil. ${NOT_SAVED}`
    case 'gone':
      return `${SUGGESTION_GONE_TOAST} ${NOT_SAVED}`
  }
}
