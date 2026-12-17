import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { GuideEventKind } from '../../data/guides.server.ts'

/* The words of Návody (`12a`–`13e`). */

export const GUIDES_TITLE = 'Návody'

/** The overview's way from a section's guides to Návody (`11a`). */
export const ALL_GUIDES_LABEL = 'Všechny návody'
export const NEW_GUIDE_LABEL = 'Nový návod'
export const SHARED_GROUP_TITLE = 'Sdílené odkazem'
export const SHARED_BADGE = 'Sdílený'
export const NO_GUIDE_YET = tied`Zatím tu žádný návod není.`

/** _upraveno 20. 11. 2026 · Jana Nováková_ under a guide in the list (`12a`). */
export function changedLine(day: string, who: string): string {
  return `upraveno ${day} · ${who}`
}

/** _upraveno 20. 11. 2026_ under a guide on the overview (`11a`). */
export function changedOn(day: string): string {
  return `upraveno ${day}`
}

export const EDIT_LABEL = 'Upravit'
export const MORE_ACTIONS_LABEL = 'Další akce s návodem'
export const DELETE_ITEM_LABEL = 'Smazat návod…'

/** The line under the title (`12b`, `12c`). */
export function guideMeta(day: string, who: string, sectionName: string | null): string {
  let changed = `upraveno ${day} · ${who}`
  return sectionName === null
    ? `Upraveno ${day} · ${who}`
    : `Pro skupinu ${sectionName} · ${changed}`
}

export const SHARED_NOTE = tied`Sdílený odkazem. Kdo má adresu, přečte si ho bez přihlášení; vyhledávače ho nenajdou.`

export const HISTORY_TITLE = 'Historie změn'
export const HISTORY_KEPT = tied`Historii nelze mazat.`

/** _Historie změn (4)_, the closed history's summary. */
export function historySummary(count: number): string {
  return `${HISTORY_TITLE} (${count})`
}

/** What happened, in the past participle, since the app does not know a person's gender. */
export const EVENT_LABELS: Readonly<Record<GuideEventKind, string>> = {
  created: 'Vytvořeno',
  edited: 'Upraveno',
  imported: 'Přeneseno z GitBooku',
  moved: 'Přesunuto do jiné skupiny',
  shared: 'Sdíleno odkazem',
  unshared: 'Sdílení zrušeno',
}

export const MISSING_TITLE = 'Tenhle návod tu není'
export const MISSING_TEXT = tied`Možná ho smazali, nebo je pro skupinu, ve které nejste. Návody, které číst můžete, jsou v seznamu.`

/* The form (`13a`–`13c`, `13e`). */

export const EDIT_TITLE = 'Upravit návod'
export const TITLE_LABEL = 'Název'
export const KEY_LABEL = 'Klíč do adresy'
export const KEY_LOCKED_HINT = tied`Nejde změnit: je v odkazech, které už lidé dostali.`

/** The key's hint on a new guide (`13b`), with where it leads. */
export function keyHint(address: string): string {
  return tied`${address} · malá písmena bez diakritiky, číslice a pomlčka. Později nejde změnit.`
}

export const BODY_LABEL = 'Text'
export const BODY_HINT = tied`Nadpisy, seznamy, tučné, odkazy a tabulky píšete značkami, viz níže.`

/* A number with its thousands apart by a narrow space that never breaks: _40 000_. */
function grouped(value: number): string {
  return value.toLocaleString('cs-CZ').replaceAll('\u00a0', '\u202f')
}

/** _2 140 / 40 000_ beside the body. */
export function bodyCount(length: number, limit: number): string {
  return `${grouped(length)} / ${grouped(limit)}`
}

export const SYNTAX_SUMMARY = 'Jak psát nadpisy, seznamy a tabulky'
export const SYNTAX_LINES: readonly string[] = [
  '## Nadpis, ### Menší nadpis',
  '- položka seznamu, 1. položka číslovaného',
  '**tučně**, *kurzívou*',
  '[text odkazu](https://…)',
  'tabulka: řádky s | mezi buňkami, pod hlavičkou | --- |',
]

export const PREVIEW_LABEL = 'Náhled'
export const PREVIEW_TITLE = 'Náhled'

export const VISIBILITY_LEGEND = 'Kdo ho uvidí'

/** What a section's option means (`13a`). */
export function sectionOptionDetail(groupEmail: string): string {
  return tied`Jen přihlášení členové skupiny ${groupEmail}.`
}

/** _Skupina Spolek_. */
export function sectionOptionName(name: string): string {
  return `Skupina ${name}`
}

export const SHARED_OPTION_NAME = 'Kdokoli s odkazem'

/** What sharing means, with the address it will have (`13a`). */
export function sharedOptionDetail(path: string): string {
  return tied`Přečte si ho bez přihlášení na adrese ${path}. Vyhledávače ho nenajdou, ale adresu jde uhodnout: pište do něj jen to, co může být veřejné.`
}

/** Under a shared guide's group option, once chosen: the one effect the page does not show. */
export function unshareWarning(path: string): string {
  return tied`Adresa ${path} přestane fungovat. Kdo ji dostal, návod už neotevře.`
}

export const SAVE_LABEL = 'Uložit návod'
export const CREATE_LABEL = 'Přidat návod'

/** The toast after a save (`13a`). */
export const SAVED_MESSAGE = 'Návod je uložený.'

/** The toast after a new guide is added. */
export const CREATED_MESSAGE = 'Návod je přidaný.'

/** The warning of a save refused because somebody saved first (`13c`). */
export function changedMeanwhileTitle(who: string): string {
  return `Návod mezitím upravil ${who}`
}

/** When they saved, and where the person's own text is now. */
export function changedMeanwhileText(time: string): string {
  return tied`${time} ho uložil. Vaše změny jsme neuložili; ve formuláři je teď jeho znění, to vaše je tady:`
}

export const UNSAVED_SUMMARY = 'Vaše neuložené znění'

/* The errors (`13e`). */

/** The summary over a refused form. */
export function errorSummaryTitle(count: number): string {
  return count === 1 ? 'Formulář má 1 chybu:' : `Formulář má ${count} chyby:`
}

export const TITLE_MISSING = 'Napište název návodu.'
export const BODY_MISSING = 'Napište text návodu.'
export const KEY_MISSING = 'Napište klíč do adresy.'
export const KEY_FORMAT = tied`Klíč může mít jen malá písmena bez diakritiky, číslice a pomlčky mezi nimi.`
export const KEY_RESERVED = tied`Tenhle klíč je vyhrazený pro adresu Nový návod. Zvolte jiný.`
export const VISIBILITY_MISSING = 'Vyberte, kdo návod uvidí.'
export const IMAGE_REFUSED = tied`Obrázky do návodu zatím vložit nejde. Dejte místo něj odkaz.`
export const TOO_DEEP = tied`Text je zanořený příliš hluboko. Zjednodušte vnořené seznamy a citace.`

/** A title over its limit. */
export function titleTooLong(limit: number): string {
  return `Název může mít nejvýš ${limit} znaků.`
}

/** A body over its limit. */
export function bodyTooLong(limit: number): string {
  return `Text může mít nejvýš ${grouped(limit)} znaků.`
}

/** A key over its limit. */
export function keyTooLong(limit: number): string {
  return `Klíč může mít nejvýš ${limit} znaků.`
}

/** A key another guide has, named by that guide's title. */
export function keyTaken(title: string): string {
  return `Tenhle klíč už má návod ${title}.`
}

/** A link in the body that is neither `https:` nor `mailto:`, named by its text. */
export function linkRefused(text: string): string {
  return `Odkaz „${text}“ musí začínat https:// nebo mailto:.`
}

/* The deletion (`13d`). */

/** The dialog's title. */
export function deleteTitle(title: string): string {
  return `Smazat návod ${title}?`
}

export const DELETE_TEXT = tied`Návod zmizí i s historií a smazání nejde vrátit.`
export const DELETE_SHARED_TEXT = tied`Je sdílený: kdo dostal odkaz, návod už neotevře.`
export const DELETE_LABEL = 'Smazat návod'
export const BACK_LABEL = 'Zpět'

/** The toast after a deletion, without _Vrátit_. */
export function deletedMessage(title: string): string {
  return `Návod ${title} je smazaný.`
}

/** The toast when a guide could not be changed because the person's right went meanwhile. */
export const NOT_KEEPER_MESSAGE = tied`Návod už upravit nemůžete: nejste ve skupině, které patří.`

/** A person as the guides name them: their name, or their address before they ever signed in. */
export function whoOf(person: { email: string; name: string | null }): string {
  return person.name ?? person.email
}
