import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The words of taking solvers off a task (`14c`): its dialog, its refusals and its toast. */

export function removalTitle(title: string): string {
  return `Odebrat řešitele úkolu „${title}“`
}

/** Which solvers can be taken off, by the board's group. */
export function removalText(groupEmail: string): string {
  return tied`Odebrat můžete jen toho, kdo už není ve skupině ${groupEmail}. Ostatní mohou úkol pustit jen za sebe.`
}

export const CHECKING_MEMBERSHIP = 'Ověřuje se členství…'

/** The service did not answer about everybody chosen, so nobody is taken off. */
export const MEMBERSHIP_UNKNOWN = tied`Zkuste to za chvíli znovu. Členství teď nelze ověřit.`

export const NOBODY_CHOSEN = tied`Vyberte aspoň jednoho řešitele.`

/**
 * Somebody chosen is still in the group, so nobody was taken off.
 *
 * @param members Their names, in the order of the list.
 * @param isEverybody Whether they are the whole list, which leaves nobody to choose instead.
 */
export function stillInGroup(members: readonly string[], isEverybody: boolean): string {
  let names = members.join(', ')
  if (isEverybody) {
    return tied`Teď nejde odebrat nikoho. Podle ověření stále ve skupině: ${names}.`
  }
  return members.length === 1
    ? tied`Odškrtněte jméno, které je podle ověření stále ve skupině: ${names}. Nikdo nebyl odebrán.`
    : tied`Odškrtněte jména, která jsou podle ověření stále ve skupině: ${names}. Nikdo nebyl odebrán.`
}

/**
 * The toast over the task (`13b`).
 *
 * @param isBack Whether the task lost its last solver and with them went back to _K řešení_.
 */
export function removedMessage(number: number, names: readonly string[], isBack: boolean): string {
  let who = names.join(', ')
  return isBack
    ? tied`Úkol #${number} je zpět ve sloupci K řešení a už ho neřeší: ${who}.`
    : tied`Úkol #${number} už neřeší: ${who}.`
}
