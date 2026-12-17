import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { guideCount } from '../guides/guide-words.ts'
import { linkCount } from '../links/link-words.ts'

/* The sentences of the sections in Settings (`20a`–`20d`), as the copywriter settled them
   (thread f7bu46ic). */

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
export const NO_KEEPER_TITLE = 'Návody a odkazy zatím nikdo nemůže upravovat'
export const NO_KEEPER_TEXT = tied`U sekce, jejíž skupina sdružuje členy spolku, zvolte Upravit a zaškrtněte políčko „Podle této skupiny Portál pozná členy spolku“. Políčko můžete zaškrtnout i při přidání sekce.`

/**
 * The lead of _Sekce_: who sees a section and in what order, and once a section is marked, who
 * may change the guides and the links.
 */
export function sectionsLead(keeperName: string | null): string {
  let lead =
    'Každou sekci vidí jen členové její skupiny Google. Na přehledu jsou sekce ve stejném pořadí jako tady.'
  return keeperName === null
    ? tied`${lead}`
    : tied`${lead} Za členy spolku považuje Portál členy skupiny u sekce ${keeperName}. Ti mohou upravovat návody a odkazy jen v sekcích, které vidí. Sdílené návody a odkazy pro všechny mohou upravovat všichni členové spolku.`
}

export const ADMINISTRATORS_LEAD = tied`Správci mění Nastavení. Samotné oprávnění správce jim nedává přístup k sekcím ani právo upravovat návody a odkazy.`

/** The mark, as the dialog's checkbox and the marked section's row say it (`20a`, `20b`). */
export const KEEPER_LINE = 'Podle této skupiny Portál pozná členy spolku'

/** The line of a section with no link and no guide. */
export const EMPTY_SECTION_LINE = 'prázdná sekce'

/**
 * What a section holds, on its row (`20a`): _2 odkazy · 1 návod_, a count of none left out, or that
 * it is empty. A narrow row may wrap: each number stays with its noun, and the dot with the count
 * before it, so no line starts with it.
 */
export function contentsLine(links: number, guides: number): string {
  let parts = [
    ...(links === 0 ? [] : [linkCount(links)]),
    ...(guides === 0 ? [] : [guideCount(guides)]),
  ].map((part) => part.replace(' ', '\u00a0'))
  return parts.length === 0 ? EMPTY_SECTION_LINE : parts.join('\u00a0· ')
}

/** `20d`: the note under a section whose group the membership service no longer knows. */
export function unknownGroupNote(groupEmail: string, keepsContent: boolean): string {
  let first = `Požádejte správce domény o povolení ověřování členství ve skupině ${groupEmail}.`
  return keepsContent
    ? tied`${first} Bez ověření členství se sekce na přehledu nezobrazí a nikdo nebude moct upravovat návody ani odkazy.`
    : tied`${first} Bez ověření členství se sekce na přehledu nezobrazí.`
}

/**
 * The hint under the mark's checkbox: who keeps the content now, and so who stops at a tick.
 *
 * @param keeperName The section carrying the mark, or `null` when none does.
 */
export function keeperCheckHint(isMarked: boolean, keeperName: string | null): string {
  if (isMarked) {
    return tied`Chcete-li pro úpravy návodů a odkazů vybrat jinou sekci, zaškrtněte toto políčko u ní.`
  }
  return keeperName === null
    ? tied`Zaškrtnutím umožníte členům skupiny upravovat návody a odkazy v sekcích, které vidí. Teď je nemůže upravovat nikdo.`
    : tied`Teď Portál pozná členy spolku podle skupiny u sekce ${keeperName}. Po uložení bude o právu upravovat návody a odkazy rozhodovat skupina vybraná výše.`
}

/** The hint under the group's field: what a change of the group does to people. */
export function groupHint(dialog: 'add' | 'edit', isMarked: boolean): string {
  if (dialog === 'add') return tied`Sekci uvidí jen členové této skupiny.`
  return isMarked
    ? tied`Po změně uvidí sekci jen členové nové skupiny. Podle ní také Portál pozná členy spolku pro úpravy návodů a odkazů. Obojí se projeví do deseti minut.`
    : tied`Po změně uvidí sekci jen členové nové skupiny. Změna se projeví do deseti minut.`
}

export function removalText(groupEmail: string): string {
  return tied`Sekce je prázdná. Z přehledu zmizí, skupina ${groupEmail} v Googlu zůstane.`
}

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
export function keeperNotRemovedMessage(name: string): string {
  return `Nejdřív vyberte pro úpravy návodů a odkazů jinou sekci. Pak můžete sekci ${name} odebrat.`
}

/**
 * The error toast of an old link to the removal of a section that holds links or guides (`20a`),
 * as the copywriter settled it in #1500.
 */
export function notEmptyMessage(name: string): string {
  return tied`Sekci ${name} nejde odebrat. Jsou v ní odkazy nebo návody.`
}
