import type { Handle } from 'remix/component'
import { clientEntry, ref } from 'remix/component'
import {
  BOARD_DRAGGING_ATTRIBUTE,
  BOARD_SAVING_ATTRIBUTE,
  CARD_AWAY_ATTRIBUTE,
  COLUMN_WAITING_ATTRIBUTE,
} from '@vednemesicnik/ui/public/board-marks.ts'
import { BoardRefusal } from '@vednemesicnik/ui/public/board-refusal/component.tsx'
import { scrollStep } from '@vednemesicnik/ui/public/order-geometry.ts'
import { endsOwnWait, WAIT_DELAY_MS } from '@vednemesicnik/ui/public/own-wait.ts'

import type { ColumnState } from '../../../domain/board-columns.ts'
import { SEEN_FIELD, TO_FIELD, VERSION_FIELD } from '../../tasks/public/task-form-fields.ts'
import { type Box, isInside, landingPlace, type Point, refusalPlace } from './board-geometry.ts'
import {
  type BoardColumn,
  type BoardMarks,
  columnsOf,
  createMarks,
  liftCard,
  listOf,
  putCard,
  scrollBox,
  showChangedCard,
  taskIdOf,
} from './board-parts.ts'
import { DRAG_CARD_ATTRIBUTE, DRAG_FORM_ID } from './drag-marks.ts'
import { REFUSALS } from './refusal-words.ts'

/** What dropping a card into a column does. */
export type CardDrop = {
  /** Where the move is sent, or where its question is. */
  href: string
  /** The move asks something first, in a dialog at its own address (`14a`, `14e`). */
  isAsked: boolean
  /** The place the card gets: the one it is dropped at, or one the column gives it. */
  lands: 'at-place' | 'first' | 'last'
}

export type DragCard = {
  column: ColumnState
  /** By the column; one that is not here does not take the card. */
  drops: Partial<Record<ColumnState, CardDrop>>
  version: number
}

export type BoardDragProps = {
  /** The cards the person may move, by the `id` of their task. */
  cards: Record<string, DragCard>
}

type RefusingColumn = keyof typeof REFUSALS

/* A press on a card is a drag once the pointer has gone this far; until then it is a click. */
const LIFT_AFTER = 4

const BUTTONS = '[data-task-card-actions] :is(a, button)'

/** A press on a card, before it is lifted. */
type Press = { card: DragCard; item: HTMLElement; pointer: Point; pointerId: number; start: Point }

/** What letting go now would do. */
type Landing = { column: BoardColumn; drop: CardDrop; place: number }

type Drag = Press & {
  board: HTMLElement
  /** Where the card stood in the window when it was lifted. */
  box: Box
  columns: BoardColumn[]
  /** The card that follows the pointer. */
  copy: HTMLElement
  frame: number
  /** The place of the card among the others of its own column. */
  from: number
  landing: Landing | null
  marks: BoardMarks
  /** The row of the columns, which scrolls sideways. */
  row: HTMLElement
}

/** Whether the card would come elsewhere than it stands. */
function isMove({ card, from }: Drag, { column, place }: Landing): boolean {
  return column.state !== card.column || place !== from
}

/**
 * Dragging a card on its board (`12b`, `12d`), by a mouse alone and by the whole card but its
 * button: a finger scrolls the board, and has the order mode and the buttons for the same moves. A
 * copy of the card follows the pointer. The column under it is tinted where it takes the card, with
 * a line where the card lands, or else a sentence by the card says what the column takes. Near
 * their edges the column, the row of columns and the page scroll by themselves. Esc, or letting go
 * where nothing would change, sends nothing.
 *
 * A drop puts the card there at once and sends the form of the board (`DRAG_FORM_ID`), or opens the
 * question of the move. While it is being saved no other card is lifted, since its place would come
 * from an order that is just changing, and after a moment the system's line runs along the column. A
 * drop whose answer does not come puts the card back; what the page says then is
 * `PageChangeFailure`'s.
 *
 * It follows the pointer itself, because the browser's own drag and drop draws the card and the
 * cursor its own way.
 */
export const BoardDrag = clientEntry(
  import.meta.url,
  function BoardDrag(handle: Handle<BoardDragProps>) {
    let press: Press | null = null
    let drag: Drag | null = null
    /* Holds what is drawn over the board, whose columns would cut it off. */
    let host: HTMLElement | null = null
    /* The column whose refusal stands by the card, also once the card is let go. */
    let refusing: RefusingColumn | null = null
    let refusal: HTMLElement | null = null
    /* Where the dragged card is in the window. */
    let cardBox: Box | null = null
    /* The form or the link of the drop being saved, with the elements that say so. */
    let saving: { board: Element; column: Element; sender: HTMLElement } | null = null
    /* Takes back what the drop did to the board before its answer came. */
    let putBack: (() => void) | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    /* The press that dragged a card ends as a click on whatever is under it. */
    let isClickSpent = false

    function setRefusing(next: RefusingColumn | null): void {
      if (next === refusing) return
      refusing = next
      handle.update()
    }

    function placeRefusal(): void {
      if (refusal === null || cardBox === null) return
      refusal.style.width = `${cardBox.right - cardBox.left}px`
      let { left, top } = refusalPlace(cardBox, refusal.offsetHeight, {
        height: window.innerHeight,
        width: document.documentElement.clientWidth,
      })
      Object.assign(refusal.style, { left: `${left}px`, top: `${top}px` })
    }

    function lift(pressed: Press): Drag | null {
      let { item, pointerId } = pressed
      let board = item.closest<HTMLElement>('[data-board]')
      let row = board?.firstElementChild
      let card = item.firstElementChild
      if (!board || !(row instanceof HTMLElement) || !(card instanceof HTMLElement)) return null

      let box = card.getBoundingClientRect()
      let copy = liftCard(card)
      host?.append(copy)
      board.setAttribute(BOARD_DRAGGING_ATTRIBUTE, '')
      /* The row would snap back from where a drag scrolls it. */
      row.style.scrollSnapType = 'none'
      item.setPointerCapture(pointerId)
      isClickSpent = true
      return {
        ...pressed,
        board,
        box,
        columns: columnsOf(board, item),
        copy,
        frame: requestAnimationFrame(step),
        from: [...item.parentElement!.children].indexOf(item),
        landing: null,
        marks: createMarks(),
        row,
      }
    }

    /** Draws where the card is, and what the column under the pointer would do with it. */
    function follow(dragged: Drag): void {
      let { box, card, columns, copy, marks, pointer, row, start } = dragged
      let right = pointer.x - start.x
      let down = pointer.y - start.y
      cardBox = {
        bottom: box.bottom + down,
        left: box.left + right,
        right: box.right + right,
        top: box.top + down,
      }
      Object.assign(copy.style, { left: `${cardBox.left}px`, top: `${cardBox.top}px` })

      let isOnBoard = isInside(row.getBoundingClientRect(), pointer)
      let over = isOnBoard
        ? columns.find(({ element }) => isInside(element.getBoundingClientRect(), pointer))
        : undefined
      let drop = over && card.drops[over.state]
      let landing: Landing | null = null
      if (over !== undefined && drop !== undefined) {
        let boxes = over.others.map((other) => other.getBoundingClientRect())
        landing = { column: over, drop, place: landingPlace(boxes, pointer.y) }
      }
      dragged.landing = landing
      let hasLine = landing?.drop.lands === 'at-place' && isMove(dragged, landing)
      let isRefused = over !== undefined && landing === null && over.state !== card.column
      if (landing !== null) marks.write(over!, 'target', hasLine ? landing.place : null)
      else if (isRefused) marks.write(over!, 'refusing', null)
      else marks.clear()
      setRefusing(isRefused ? (over!.state as RefusingColumn) : null)
      placeRefusal()
    }

    /** One frame of a drag: what is under the pointer moves also while the pointer stands. */
    function step(): void {
      if (drag === null) return
      let { board, landing, pointer, row } = drag
      scrollBox(row, pointer, 'sideways')
      let list = landing?.drop.lands === 'at-place' ? listOf(landing.column.element) : null
      if (list !== null) scrollBox(list, pointer, 'down')
      let { bottom, top } = board.getBoundingClientRect()
      let pageStep = scrollStep({
        bottom,
        pointer: pointer.y,
        top,
        windowHeight: window.innerHeight,
      })
      if (pageStep !== 0) window.scrollBy({ behavior: 'instant', top: pageStep })
      follow(drag)
      drag.frame = requestAnimationFrame(step)
    }

    /** The board as the server drew it, with nothing under the pointer. */
    function release(): Drag | null {
      let released = drag
      press = null
      drag = null
      if (released === null) return null
      let { board, copy, frame, item, marks, row } = released
      cancelAnimationFrame(frame)
      copy.remove()
      item.firstElementChild?.removeAttribute(CARD_AWAY_ATTRIBUTE)
      marks.clear()
      board.removeAttribute(BOARD_DRAGGING_ATTRIBUTE)
      row.style.removeProperty('scroll-snap-type')
      return released
    }

    function drop(): void {
      let dropped = release()
      if (dropped === null || dropped.landing === null) return
      let { board, card, item, landing } = dropped
      let { column, drop, place } = landing
      if (!isMove(dropped, landing)) return
      let form = document.getElementById(DRAG_FORM_ID)
      if (!(form instanceof HTMLFormElement)) return

      let isAtPlace = drop.lands === 'at-place'
      let ids = column.others.map(taskIdOf)
      /* The order the person saw, with the card itself where it stood in it. */
      let seen = column.state === card.column ? ids.toSpliced(dropped.from, 0, taskIdOf(item)) : ids
      let fields = {
        [SEEN_FIELD]: isAtPlace ? seen.join(',') : '',
        [TO_FIELD]: isAtPlace ? String(place) : '',
      }
      let before = { 'at-place': column.others[place], first: column.others[0], last: undefined }
      putBack = putCard(item, column.element, before[drop.lands] ?? null)

      let sender = drop.isAsked ? linkTo(drop.href, fields) : form
      saving = { board, column: column.element, sender }
      board.setAttribute(BOARD_SAVING_ATTRIBUTE, '')
      timer = setTimeout(
        () => column.element.setAttribute(COLUMN_WAITING_ATTRIBUTE, ''),
        WAIT_DELAY_MS,
      )
      if (sender !== form) return sender.click()
      for (let [name, value] of Object.entries({
        ...fields,
        [VERSION_FIELD]: String(card.version),
      })) {
        let field = form.elements.namedItem(name)
        if (field instanceof HTMLInputElement) field.value = value
      }
      form.action = drop.href
      form.requestSubmit()
    }

    /** A link to the question of a move, with the place the answer puts the card to. */
    function linkTo(href: string, fields: Record<string, string>): HTMLAnchorElement {
      let link = document.createElement('a')
      link.href = fields[TO_FIELD] === '' ? href : `${href}&${new URLSearchParams(fields)}`
      link.setAttribute('data-rmx-reset-scroll', 'false')
      link.hidden = true
      host?.append(link)
      return link
    }

    function end(): void {
      clearTimeout(timer)
      if (saving === null) return
      let { board, column, sender } = saving
      saving = null
      board.removeAttribute(BOARD_SAVING_ATTRIBUTE)
      column.removeAttribute(COLUMN_WAITING_ATTRIBUTE)
      if (sender instanceof HTMLAnchorElement) sender.remove()
    }

    if (typeof window !== 'undefined') {
      let { signal } = handle
      let follows = (event: PointerEvent) => event.pointerId === (drag ?? press)?.pointerId

      document.addEventListener(
        'pointerdown',
        (event) => {
          isClickSpent = false
          setRefusing(null)
          /* With Ctrl a Mac opens the context menu. */
          if (event.pointerType !== 'mouse' || event.button !== 0 || event.ctrlKey) return
          let target = event.target as Element | null
          let item = target?.closest<HTMLElement>(`[${DRAG_CARD_ATTRIBUTE}]`)
          if (!item || target?.closest(BUTTONS) || saving !== null) return
          let card = handle.props.cards[taskIdOf(item)]
          if (card === undefined) return
          let start = { x: event.clientX, y: event.clientY }
          press = { card, item, pointer: start, pointerId: event.pointerId, start }
        },
        { capture: true, signal },
      )
      document.addEventListener(
        'pointermove',
        (event) => {
          if (!follows(event)) return
          let pointer = { x: event.clientX, y: event.clientY }
          if (event.buttons === 0) {
            /* It was let go where the page does not hear of it. */
            release()
            setRefusing(null)
          } else if (drag !== null) {
            drag.pointer = pointer
          } else if (
            press !== null &&
            Math.hypot(pointer.x - press.start.x, pointer.y - press.start.y) >= LIFT_AFTER
          ) {
            drag = lift({ ...press, pointer })
            if (drag === null) press = null
            else follow(drag)
          }
        },
        { signal },
      )
      document.addEventListener(
        'pointerup',
        (event) => {
          if (!follows(event)) return
          press = null
          /* The last move may not have been drawn yet. */
          if (drag !== null) {
            follow(Object.assign(drag, { pointer: { x: event.clientX, y: event.clientY } }))
          }
          drop()
        },
        { signal },
      )
      /* The system took the pointer, for a window over this one. */
      for (let lost of ['pointercancel', 'lostpointercapture'] as const) {
        document.addEventListener(
          lost,
          (event) => {
            if (!follows(event)) return
            release()
            setRefusing(null)
          },
          { signal },
        )
      }
      /* The browser would drag the link of the title or select the words of the card. */
      for (let own of ['dragstart', 'selectstart'] as const) {
        document.addEventListener(own, (event) => press !== null && event.preventDefault(), {
          signal,
        })
      }
      document.addEventListener(
        'click',
        (event) => {
          /* A press of a key is a click too, without a count. */
          if (!isClickSpent || !event.isTrusted || event.detail === 0) return
          isClickSpent = false
          event.preventDefault()
          event.stopPropagation()
        },
        { capture: true, signal },
      )
      document.addEventListener(
        'keydown',
        (event) => {
          if (drag !== null && event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            release()
          }
          if (drag === null) setRefusing(null)
        },
        { capture: true, signal },
      )
      document.addEventListener('wheel', () => drag === null && setRefusing(null), {
        capture: true,
        passive: true,
        signal,
      })
      handle.frame.addEventListener(
        'reloadComplete',
        () => {
          /* The columns a drag knows are those of the page before. */
          release()
          setRefusing(null)
          end()
        },
        { signal },
      )
      window.addEventListener(
        'rmx:navigation',
        (event) => {
          release()
          setRefusing(null)
          let undo: (() => void) | null = null
          if (saving !== null && event.element === saving.sender) {
            undo = putBack
            putBack = null
          }
          event.finished.then(
            (stopped) => (stopped.aborted ? undo?.() : showChangedCard()),
            () => undo?.(),
          )
          if (endsOwnWait(event, saving?.sender ?? null)) end()
        },
        { signal },
      )
      /* Sent without the runtime, the page may come back from the browser's cache still waiting. */
      window.addEventListener(
        'pageshow',
        (event) => {
          if (!event.persisted) return
          putBack?.()
          putBack = null
          end()
        },
        { signal },
      )
      signal.addEventListener('abort', () => {
        clearTimeout(timer)
        release()
      })
    }

    return () => (
      <div
        mix={ref((node) => {
          host = node as HTMLElement
        })}
        style={{ display: 'contents' }}
      >
        {refusing === null ? null : (
          <BoardRefusal
            key={refusing}
            mix={ref((node) => {
              refusal = node as HTMLElement
              placeRefusal()
            })}
          >
            {REFUSALS[refusing]}
          </BoardRefusal>
        )}
      </div>
    )
  },
)
