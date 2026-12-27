import {
  CARD_AWAY_ATTRIBUTE,
  CARD_LIFTED_ATTRIBUTE,
  COLUMN_DROP_ATTRIBUTE,
  COLUMN_LANDS_FIRST_ATTRIBUTE,
  type ColumnDrop,
  LANDS_AFTER_ATTRIBUTE,
} from '@vednemesicnik/ui/public/board-marks.ts'
import { scrollStep } from '@vednemesicnik/ui/public/order-geometry.ts'

import type { ColumnState } from '../../../domain/board-columns.ts'
import type { Point } from './board-geometry.ts'
import { DRAG_CARD_ATTRIBUTE, DRAG_COLUMN_ATTRIBUTE } from './drag-marks.ts'

/* The elements of a board a drag reads and moves. */

export type BoardColumn = {
  element: HTMLElement
  /** The `<li>`s of its cards without the dragged one, top to bottom. */
  others: HTMLElement[]
  state: ColumnState
}

export function columnsOf(board: Element, dragged: Element): BoardColumn[] {
  return [...board.querySelectorAll<HTMLElement>(`[${DRAG_COLUMN_ATTRIBUTE}]`)].map((element) => ({
    element,
    others: [...element.querySelectorAll<HTMLElement>(`[${DRAG_CARD_ATTRIBUTE}]`)].filter(
      (item) => item !== dragged,
    ),
    state: element.getAttribute(DRAG_COLUMN_ATTRIBUTE) as ColumnState,
  }))
}

/** The `id` of the task a card's `<li>` stands for. */
export function taskIdOf(item: Element): string {
  return item.getAttribute(DRAG_CARD_ATTRIBUTE) ?? ''
}

/** The list of a column's cards; one without a card has a sentence instead. */
export function listOf(column: Element): HTMLElement | null {
  return column.querySelector<HTMLElement>(':scope > ol')
}

/**
 * Leaves the card faded in its column and returns the copy that follows the pointer, which goes
 * through it to the board, whose cursor says what a drop would do.
 */
export function liftCard(card: HTMLElement): HTMLElement {
  let copy = card.cloneNode(true) as HTMLElement
  copy.inert = true
  copy.setAttribute(CARD_LIFTED_ATTRIBUTE, '')
  Object.assign(copy.style, {
    pointerEvents: 'none',
    position: 'fixed',
    width: `${card.getBoundingClientRect().width}px`,
    zIndex: '1',
  })
  card.setAttribute(CARD_AWAY_ATTRIBUTE, '')
  return copy
}

/** What a drag says on the column under the pointer and on the card its line stands after. */
export type BoardMarks = {
  clear(): void
  /** @param place The place of the line among the other cards, or `null` for none. */
  write(column: BoardColumn, drop: ColumnDrop, place: number | null): void
}

/** The marks of one drag. They are written every frame, so only a change touches the page. */
export function createMarks(): BoardMarks {
  let marks: { element: Element; name: string }[] = []
  let written = ''

  function clear(): void {
    for (let { element, name } of marks) element.removeAttribute(name)
    marks = []
    written = ''
  }

  function add(element: Element, name: string, value = ''): void {
    element.setAttribute(name, value)
    marks.push({ element, name })
  }

  return {
    clear,
    write({ element, others, state }, drop, place) {
      let next = `${state} ${drop} ${place}`
      if (next === written) return
      clear()
      written = next
      add(element, COLUMN_DROP_ATTRIBUTE, drop)
      if (place === 0) add(element, COLUMN_LANDS_FIRST_ATTRIBUTE)
      else if (place !== null) add(others[place - 1]!, LANDS_AFTER_ATTRIBUTE)
    },
  }
}

/**
 * Puts a card into a column before the page that has it there comes.
 *
 * @param before The card it lands before, or `null` at the end.
 * @returns What takes it back.
 */
export function putCard(
  item: HTMLElement,
  column: HTMLElement,
  before: HTMLElement | null,
): () => void {
  let home = item.parentElement!
  let next = item.nextElementSibling
  let list = listOf(column)
  let sentence = list === null ? column.querySelector<HTMLElement>(':scope > p') : null
  if (list === null) {
    list = home.cloneNode(false) as HTMLElement
    column.insertBefore(list, sentence)
  }
  if (sentence !== null) sentence.hidden = true
  list.insertBefore(item, before)
  item.scrollIntoView({ block: 'nearest', inline: 'nearest' })

  return () => {
    /* Another page may have replaced the board meanwhile. */
    if (!home.isConnected || !item.isConnected) return
    home.insertBefore(item, next?.parentElement === home ? next : null)
    if (sentence === null) return
    sentence.hidden = false
    list.remove()
  }
}

/** Scrolls the board to the card its page marks as just moved. */
export function showChangedCard(): void {
  document
    .querySelector('[data-board] [data-task-card][data-changed]')
    ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

/** Scrolls a box a step towards its edge the pointer is near, while it goes on past that edge. */
export function scrollBox(box: Element, pointer: Point, direction: 'down' | 'sideways'): void {
  let { height, left, top, width } = box.getBoundingClientRect()
  if (direction === 'down') {
    let step = scrollStep({
      bottom: box.scrollHeight - box.scrollTop,
      pointer: pointer.y - top,
      top: -box.scrollTop,
      windowHeight: height,
    })
    if (step !== 0) box.scrollBy({ behavior: 'instant', top: step })
    return
  }
  let step = scrollStep({
    bottom: box.scrollWidth - box.scrollLeft,
    pointer: pointer.x - left,
    top: -box.scrollLeft,
    windowHeight: width,
  })
  if (step !== 0) box.scrollBy({ behavior: 'instant', left: step })
}
