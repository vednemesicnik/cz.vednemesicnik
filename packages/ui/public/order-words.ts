import { tied } from './typography.ts'

/* The words of a list being ordered, as the copywriter settled them for Portál's links,
   Publikace's roles and Úkoly's columns. */

export const ORDER_LABEL = 'Seřadit'
export const ORDER_DONE_LABEL = 'Hotovo'

/** What _Na začátek_ says to a screen reader: _Na začátek: Publikace_. */
export function moveToStartLabel(name: string): string {
  return `Na začátek: ${name}`
}

/** What _Výš_ says to a screen reader, since it shows an arrow alone: _Výš: Publikace_. */
export function moveUpLabel(name: string): string {
  return `Výš: ${name}`
}

/** What _Níž_ says to a screen reader: _Níž: Publikace_. */
export function moveDownLabel(name: string): string {
  return `Níž: ${name}`
}

/** The heading of a list being ordered: _Redakce · řazení_. */
export function orderingTitle(listName: string): string {
  return `${listName} · řazení`
}

/** Where an item stands, `index` counted from 0: _Pozice 2, celkem 9._ */
export function placeText(index: number, total: number): string {
  return tied`Pozice ${index + 1}, celkem ${total}.`
}

/** What a screen reader hears after a move, by a button or a drag. */
export function movedText(name: string, index: number, total: number): string {
  return tied`Přesunuto: ${name}. ${placeText(index, total)}`
}
