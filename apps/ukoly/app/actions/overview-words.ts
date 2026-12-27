import { NBSP } from '@vednemesicnik/ui/public/typography.ts'

/*
 * What a board's row in the overview says of its counts (`10d`). The form follows the number, zero
 * as five, and a number never ends a line without what it counts.
 */

/** `1 volný`, `2 volné`, `5 volných`. */
export function freeText(count: number): string {
  return counted(count, 'volný', 'volné', 'volných')
}

/** `1 rozpracovaný`, `2 rozpracované`, `5 rozpracovaných`. */
export function startedText(count: number): string {
  return counted(count, 'rozpracovaný', 'rozpracované', 'rozpracovaných')
}

/** `5 k řešení`. */
export function readyText(count: number): string {
  return `${count}${NBSP}k${NBSP}řešení`
}

/** `8 v zásobníku`. */
export function backlogText(count: number): string {
  return `${count}${NBSP}v${NBSP}zásobníku`
}

function counted(count: number, one: string, few: string, many: string): string {
  let form = count === 1 ? one : count >= 2 && count <= 4 ? few : many
  return `${count}${NBSP}${form}`
}
