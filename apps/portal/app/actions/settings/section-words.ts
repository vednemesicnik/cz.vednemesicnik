import {
  GROUP_CHANGE_SHOWS,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { linkCount } from '../links/link-words.ts'

/* The sentences of the sections in Settings (`20a`–`20d`), as the copywriter settled them
   (threads f7bu46ic and 8ik4q6sk). */

/** The heading of the sections' part of Settings. */
export const SECTIONS_TITLE = 'Sekce'

/** The longest name a section takes, which its field holds to as well. */
export const NAME_MAX_LENGTH = 40

export const NAME_MISSING = 'Zadejte název sekce.'
export const NAME_TOO_LONG = `Zkraťte název na nejvýš ${NAME_MAX_LENGTH} znaků.`

export function duplicateNameMessage(name: string): string {
  return `Zvolte jiný název. Sekce ${name} už existuje.`
}

export function duplicateGroupMessage(sectionName: string): string {
  return `Zadejte jinou skupinu. Tato skupina už má sekci ${sectionName}.`
}

/** `20c`: no section carries the mark yet. */
export const NO_KEEPER_TITLE = 'Odkazy zatím nikdo nemůže upravovat'
export const NO_KEEPER_TEXT = tied`U sekce, jejíž skupina sdružuje členy spolku, zvolte Upravit a zaškrtněte políčko „Podle této skupiny Portál pozná členy spolku“. Políčko můžete zaškrtnout i při přidání sekce.`

/**
 * The lead of _Sekce_: who sees a section and in what order, and once a section is marked, who
 * may change the links.
 */
export function sectionsLead(keeperName: string | null): string {
  let lead =
    'Každou sekci vidí jen členové její skupiny Google. Na přehledu jsou sekce ve stejném pořadí jako tady.'
  return keeperName === null
    ? tied`${lead}`
    : tied`${lead} Za členy spolku považuje Portál členy skupiny u sekce ${keeperName}. V každé sekci mohou odkazy upravovat jen členové spolku, kteří ji vidí. Odkazy v části Pro všechny mohou upravovat všichni členové spolku.`
}

/** Under the sections being ordered (`20a`): why _Pro všechny_ is not among them. */
export const EVERYONE_NOT_ORDERED = tied`Část Pro všechny se neřadí. Na přehledu i na stránce Odkazy je vždy poslední.`

export const ADMINISTRATORS_LEAD = tied`Správci mění Nastavení. Samotné oprávnění správce jim nedává přístup k sekcím ani právo upravovat odkazy.`

/** The mark, as the dialog's checkbox and the marked section's row say it (`20a`, `20b`). */
export const KEEPER_LINE = 'Podle této skupiny Portál pozná členy spolku'

/** The line of a section with no link. */
export const EMPTY_SECTION_LINE = 'prázdná sekce'

/**
 * What a section holds, on its row (`20a`): _2 odkazy_, or that it is empty. The number stays with
 * its noun on a narrow row.
 */
export function contentsLine(links: number): string {
  return links === 0 ? EMPTY_SECTION_LINE : linkCount(links).replace(' ', '\u00a0')
}

/** `20d`: the note under a section whose group the membership service no longer knows. */
export function unknownGroupNote(groupEmail: string, keepsContent: boolean): string {
  let first = unknownGroupMessage(groupEmail)
  return keepsContent
    ? tied`${first} Bez ověření členství se sekce na přehledu nezobrazí a nikdo nebude moct upravovat odkazy.`
    : tied`${first} Bez ověření členství se sekce na přehledu nezobrazí.`
}

/**
 * The hint under the mark's checkbox: who keeps the content now, and so who stops at a tick.
 *
 * @param keeperName The section carrying the mark, or `null` when none does.
 */
export function keeperCheckHint(isMarked: boolean, keeperName: string | null): string {
  if (isMarked) {
    return tied`Chcete-li, aby Portál poznal členy spolku podle jiné skupiny, zaškrtněte toto políčko u příslušné sekce.`
  }
  return keeperName === null
    ? tied`Zaškrtnutím umožníte členům této skupiny upravovat odkazy v sekcích, které vidí, i v části Pro všechny. Teď odkazy nemůže upravovat nikdo.`
    : tied`Teď Portál pozná členy spolku podle skupiny u sekce ${keeperName}. Pokud políčko zaškrtnete, po uložení bude Portál poznávat členy spolku podle skupiny vybrané výše.`
}

/** The hint under the group's field: what a change of the group does to people. */
export function groupHint(dialog: 'add' | 'edit', isMarked: boolean): string {
  if (dialog === 'add') return tied`Sekci uvidí jen členové této skupiny.`
  return isMarked
    ? tied`Po změně uvidí sekci jen členové nové skupiny. Podle nové skupiny také Portál pozná členy spolku. Obojí se projeví do 10 minut.`
    : tied`Po změně uvidí sekci jen členové nové skupiny. ${GROUP_CHANGE_SHOWS}`
}

/** `20b`: what a removal does, under the section's name and its group's address. */
export const REMOVAL_TEXT = tied`Sekce je prázdná. Z přehledu zmizí, skupina v Googlu zůstane.`

export function addedMessage(name: string): string {
  return `Přidána sekce ${name}.`
}

export function savedMessage(name: string): string {
  return `Sekce ${name} je uložená.`
}

/** The toast of a save that moved the mark, which changes the work of people outside Settings. */
export function keeperMovedMessage(name: string): string {
  return `Portál teď pozná členy spolku podle skupiny u sekce ${name}.`
}

export function removedMessage(name: string): string {
  return `Sekce ${name} je odebraná.`
}

/** The error toast of an old link to the removal of the marked section (`20a`). */
export const KEEPER_NOT_REMOVED = tied`U jiné sekce nejdřív zaškrtněte políčko „${KEEPER_LINE}“ a změnu uložte.`

/**
 * The error toast of an old link to the removal of a section that holds a link (`20a`): the step
 * first, which names no one, since an administrator outside the section's group cannot take it.
 */
export function notEmptyMessage(name: string): string {
  return tied`Nejdřív je potřeba ze sekce ${name} odebrat všechny odkazy.`
}
