import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The sentences of the sections in Settings (`20a`–`20d`), working copy until the copywriter has
   been through them. */

/** The longest name a section takes, which its field holds to as well. */
export const NAME_MAX_LENGTH = 40

export const NAME_MISSING = 'Zadejte název sekce.'
export const NAME_TOO_LONG = `Název může mít nejvýš ${NAME_MAX_LENGTH} znaků.`

export function duplicateNameMessage(name: string): string {
  return `Sekce ${name} už je.`
}

export function duplicateGroupMessage(sectionName: string): string {
  return `Tahle skupina už má sekci ${sectionName}.`
}

/** `20c`: no section carries the mark yet. */
export const NO_KEEPER_TITLE = 'Návody a odkazy zatím nikdo nemůže upravovat'
export const NO_KEEPER_TEXT = tied`U sekce, jejíž členové je mají upravovat, to zaškrtněte v Upravit, nebo při přidání sekce.`

export function sectionsLead(keeperName: string | null): string {
  let lead = 'Sekci vidí na přehledu jen členové její skupiny, v pořadí tohoto seznamu.'
  return keeperName === null
    ? tied`${lead}`
    : tied`${lead} Návody a odkazy upravují členové sekce ${keeperName}.`
}

export function administratorsLead(keeperName: string | null): string {
  return keeperName === null
    ? tied`Správci mění Nastavení. Návody a odkazy upravují, jen když jsou v sekci, jejíž členové je upravují.`
    : tied`Správci mění Nastavení. Návody a odkazy upravují, jen když jsou v sekci ${keeperName}.`
}

/** The third line of the marked section's row (`20a`). */
export const KEEPER_LINE = 'Její členové upravují návody a odkazy.'

/** Every section is empty until #1501 and #1502 give it links and guides. */
export const EMPTY_SECTION_LINE = 'nic v ní není'

/** `20d`: the note under a section whose group the membership service no longer knows. */
export function unknownGroupNote(groupEmail: string, keepsContent: boolean): string {
  let first = `Požádejte člověka, který spravuje Google Workspace, o povolení skupiny ${groupEmail} pro ověřování členství.`
  return keepsContent
    ? tied`${first} Do té doby sekci nikdo nevidí a návody a odkazy nikdo nemůže upravovat.`
    : tied`${first} Do té doby sekci nikdo nevidí.`
}

/** The mark's checkbox in the section's dialog (`20b`). */
export const KEEPER_CHECK = 'Členové sekce upravují návody a odkazy'

/**
 * The hint under the mark's checkbox: who keeps the content now, and so who stops at a tick.
 *
 * @param keeperName The section carrying the mark, or `null` when none does.
 */
export function keeperCheckHint(isMarked: boolean, keeperName: string | null): string {
  if (isMarked) {
    return tied`Návody a odkazy musí někdo upravovat. Jinou sekci zvolíte zaškrtnutím u ní.`
  }
  return keeperName === null
    ? tied`Teď je nikdo upravovat nemůže.`
    : tied`Teď je upravují členové sekce ${keeperName}. Po zaškrtnutí je upravovat přestanou.`
}

/** The hint under the group's field: what a change of the group does to people. */
export function groupHint(dialog: 'add' | 'edit', isMarked: boolean): string {
  if (dialog === 'add') return tied`Sekci uvidí jen členové této skupiny.`
  return isMarked
    ? tied`Po změně sekci uvidí a návody a odkazy budou upravovat členové nové skupiny; kdo je jen ve staré, o obojí do deseti minut přijde.`
    : tied`Po změně sekci uvidí členové nové skupiny; kdo je jen ve staré, ji do deseti minut vidět přestane.`
}

export function removalText(groupEmail: string): string {
  return tied`Nic v ní není. Členové skupiny ${groupEmail} ji na přehledu přestanou vidět; skupina v Googlu zůstane.`
}

export function addedMessage(name: string): string {
  return `Přidána sekce ${name}.`
}

export function savedMessage(name: string): string {
  return `Sekce ${name} je uložená.`
}

/** The toast of a save that moved the mark, which changes the work of people outside Settings. */
export function keeperMovedMessage(name: string): string {
  return `Návody a odkazy teď upravují členové sekce ${name}.`
}

export function removedMessage(name: string): string {
  return `Sekce ${name} je odebraná.`
}

/** The error toast of an old link to the removal of the marked section (`20a`). */
export function keeperNotRemovedMessage(name: string): string {
  return `Sekci ${name} nejde odebrat. Její členové upravují návody a odkazy.`
}
