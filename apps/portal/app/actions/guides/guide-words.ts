import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { GuideEventKind } from '../../data/guides.server.ts'

/* The words of Návody (`12a`–`13e`). */

export const GUIDES_TITLE = 'Návody'

/** The overview's way from a section's guides to Návody (`11a`). */
export const ALL_GUIDES_LABEL = 'Všechny návody'
export const NEW_GUIDE_LABEL = 'Nový návod'
export const SHARED_GROUP_TITLE = 'Sdílené odkazem'
export const SHARED_BADGE = 'Sdílený'
/** _1 návod_, _2 návody_, _5 návodů_. */
export function guideCount(count: number): string {
  if (count === 1) return '1 návod'
  if (count >= 2 && count <= 4) return `${count} návody`
  return `${count} návodů`
}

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
  return sectionName === null
    ? `Upraveno ${day} · ${who}`
    : `Sekce ${sectionName} · upraveno ${day} · ${who}`
}

export const SHARED_NOTE = tied`Sdílený návod si bez přihlášení přečte kdokoli s odkazem. Adresu lze uhodnout.`

export const HISTORY_TITLE = 'Historie změn'
/** Nobody deletes a record by hand; the retention and the guide's deletion do. */
export const HISTORY_KEPT = tied`Jednotlivé záznamy nemůžete smazat. Zmizí po třech letech nebo se smazáním návodu.`

/** _Historie změn (4)_, the closed history's summary. */
export function historySummary(count: number): string {
  return `${HISTORY_TITLE} (${count})`
}

/** What happened, in the past participle, since the app does not know a person's gender. */
export const EVENT_LABELS: Readonly<Record<GuideEventKind, string>> = {
  created: 'Vytvořeno',
  edited: 'Upraveno',
  imported: 'Přeneseno z GitBooku',
  moved: 'Přesunuto do jiné sekce',
  shared: 'Sdíleno odkazem',
  unshared: 'Sdílení zrušeno',
}

/* `12e` names no reason: a guide never there, deleted, of another section or not the person's to
   change all answer the same. */
export const MISSING_TITLE = 'Tahle stránka není dostupná'
export const MISSING_TEXT = tied`V seznamu najdete návody, které můžete číst.`

/* The form (`13a`–`13c`, `13e`). */

export const EDIT_TITLE = 'Upravit návod'
export const TITLE_LABEL = 'Název'
export const KEY_LABEL = 'Klíč do adresy'
export const KEY_LOCKED_HINT = tied`Klíč je součástí adresy návodu a nejde změnit.`

/** The key's hint on a new guide (`13b`), with where it leads. */
export function keyHint(address: string): string {
  return tied`${address} · Malá písmena bez diakritiky, číslice a spojovníky mezi nimi. Po uložení klíč nejde změnit.`
}

export const BODY_LABEL = 'Text'
export const BODY_HINT = tied`Text formátujte pomocí značek.`

/* A number with its thousands apart by a narrow space that never breaks: _40 000_. */
function grouped(value: number): string {
  return value.toLocaleString('cs-CZ').replaceAll('\u00a0', '\u202f')
}

/** _2 140 / 40 000 znaků_ beside the body, counted when the page was drawn. */
export function bodyCount(length: number, limit: number): string {
  return tied`${grouped(length)} / ${grouped(limit)} znaků · Počet aktualizujete tlačítkem Náhled.`
}

export const SYNTAX_SUMMARY = 'Jak formátovat text, odkazy a tabulky'
export const SYNTAX_LINES: readonly string[] = [
  '## Nadpis, ### Menší nadpis',
  '- položka seznamu, 1. položka číslovaného',
  '**tučně**, *kurzívou*',
  '[text odkazu](https://…)',
  '| Zdroj | Licence |\n| --- | --- |\n| Fotobanka | CC BY |',
]

export const PREVIEW_LABEL = 'Náhled'
export const PREVIEW_TITLE = 'Náhled'

export const VISIBILITY_LEGEND = 'Kdo ho uvidí'

/** What a section's option means (`13a`). */
export function sectionOptionDetail(groupEmail: string): string {
  return tied`Jen přihlášení členové skupiny ${groupEmail}.`
}

/** _Sekce Spolek_. */
export function sectionOptionName(name: string): string {
  return `Sekce ${name}`
}

export const SHARED_OPTION_NAME = 'Kdokoli s odkazem'

/** What sharing means, with the address it will have (`13a`). */
export function sharedOptionDetail(path: string): string {
  return tied`Na adrese ${path} si návod přečte kdokoli bez přihlášení. Adresu lze uhodnout. Pište jen to, co může být veřejné.`
}

/** Under a shared guide's group option, once chosen: the one effect the page does not show. */
export function unshareWarning(path: string): string {
  return tied`Po uložení přestane adresa ${path} fungovat.`
}

export const SAVE_LABEL = 'Uložit návod'
export const CREATE_LABEL = 'Přidat návod'

/** The toast after a save (`13a`). */
export const SAVED_MESSAGE = 'Návod je uložený.'

/** The toast after a new guide is added. */
export const CREATED_MESSAGE = 'Návod je přidaný.'

/* The warning of a save refused because somebody saved first (`13c`). It names who saved last
   without a verb, since the app does not know their gender. */
export const CHANGED_MEANWHILE_TITLE = 'Vaše změny se neuložily'

/** _Poslední změna · Marie Horáková · 17. 12. 2026 ve 19:47_. */
export function lastChangeLine(who: string, time: string): string {
  return `Poslední změna · ${who} · ${time}`
}

export const CHANGED_MEANWHILE_TEXT = tied`Porovnejte svůj text níže s aktuálním zněním ve formuláři. Název a volbu „Kdo ho uvidí“ zkontrolujte znovu.`

export const UNSAVED_SUMMARY = 'Váš neuložený text'

/* The errors (`13e`). */

/** The summary over a refused form. */
export function errorSummaryTitle(count: number): string {
  let noun = count === 1 ? 'chybu' : count < 5 ? 'chyby' : 'chyb'
  return `Opravte ${count} ${noun} ve formuláři:`
}

export const TITLE_MISSING = 'Napište název návodu.'
export const BODY_MISSING = 'Napište text návodu.'
export const KEY_MISSING = 'Napište klíč do adresy.'
export const KEY_FORMAT = tied`Použijte jen malá písmena bez diakritiky a číslice. Spojovníky pište jen mezi ně.`
export const KEY_RESERVED = tied`Zvolte jiný klíč. Klíč „new“ patří stránce Nový návod.`

/** A save refused with the key empty, which the form now offers made of the title (`13b`). */
export const KEY_OFFERED = tied`Zkontrolujte klíč doplněný z názvu a uložte návod znovu.`
export const VISIBILITY_MISSING = 'Vyberte, kdo návod uvidí.'
export const IMAGE_REFUSED = tied`Vložte místo obrázku odkaz. Obrázky do návodu zatím nejde vložit.`
export const TOO_DEEP = tied`Zjednodušte vnořené seznamy a citace.`

/** A title over its limit. */
export function titleTooLong(limit: number): string {
  return `Zkraťte název na nejvýš ${limit} znaků.`
}

/** A body over its limit. */
export function bodyTooLong(limit: number): string {
  return `Zkraťte text na nejvýš ${grouped(limit)} znaků.`
}

/** A key over its limit. */
export function keyTooLong(limit: number): string {
  return `Zkraťte klíč na nejvýš ${limit} znaků.`
}

/**
 * A key another guide has, named by that guide's title only for somebody who may read it.
 *
 * @param title The title, or `null` for a guide the person may not read.
 */
export function keyTaken(title: string | null): string {
  return title === null
    ? 'Zvolte jiný klíč. Tenhle už používá jiný návod.'
    : `Zvolte jiný klíč. Tenhle už má návod „${title}“.`
}

/** A link in the body that is neither `https:` nor `mailto:`, named by its text. */
export function linkRefused(text: string): string {
  return `U odkazu „${text}“ použijte adresu začínající na https:// nebo mailto:`
}

/* The deletion (`13d`). */

/** The dialog's title. */
export function deleteTitle(title: string): string {
  return `Smazat návod ${title}?`
}

export const DELETE_TEXT = tied`Návod zmizí i s historií a smazání nejde vrátit.`
export const DELETE_SHARED_TEXT = tied`Návod už nepůjde otevřít ani přes sdílený odkaz.`
export const DELETE_LABEL = 'Smazat návod'
export const BACK_LABEL = 'Zpět'

/** The toast after a deletion, without _Vrátit_. */
export function deletedMessage(title: string): string {
  return `Návod ${title} je smazaný.`
}

/* The toasts when a guide could not be saved or deleted because the person's right went meanwhile,
   for whatever reason: a group left, or the association. */
export const NOT_SAVED_MESSAGE = tied`Návod se neuložil. Už ho nemůžete upravovat.`
export const NOT_DELETED_MESSAGE = tied`Návod se nesmazal. Už ho nemůžete smazat.`

/** A person as the guides name them: their name, or their address before they ever signed in. */
export function whoOf(person: { email: string; name: string | null }): string {
  return person.name ?? person.email
}
