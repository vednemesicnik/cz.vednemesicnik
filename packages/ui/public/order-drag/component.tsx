import type { Handle } from 'remix/component'
import { clientEntry } from 'remix/component'

import { landingPlace, lowestTop, scrollStep } from '../order-geometry.ts'
import {
  ORDER_GRIP_ATTRIBUTE,
  ORDER_PLACE_FIELD,
  ORDER_POSITION_ATTRIBUTE,
} from '../order-marks.ts'
import { WAIT_DELAY_MS, watchOwnWaitEnd } from '../own-wait.ts'
import { WaitLine } from '../wait-line/component.tsx'

/* A press on the grip is a drag once the pointer has gone this far. */
const LIFT_AFTER = 4

const MAKE_ROOM_MS = 150

/* The list's box, rounded as the list is inside its 1px border, so the line keeps to its corners. */
const LINE_CLIP = {
  borderRadius: 'calc(var(--radius-lg) - 1px)',
  inset: '1px',
  overflow: 'hidden',
  pointerEvents: 'none',
  position: 'absolute',
  zIndex: 1,
} as const

/** A press on a grip, before the row is lifted. */
type Press = {
  grip: Element
  list: HTMLElement
  pointerId: number
  /** The pointer in the window, as it is now. */
  pointerY: number
  row: HTMLElement
  /** The pointer on the page when it went down. */
  startY: number
}

type Drag = Press & {
  frame: number
  from: number
  heights: number[]
  /** Where the row would land now. */
  place: number
  /** The rows in the order the drag started from. */
  rows: HTMLElement[]
  /** Stands where the row would land. */
  slot: HTMLElement
  startTop: number
}

function rowsOf(list: HTMLElement): HTMLElement[] {
  return [...list.children].filter((child) => child instanceof HTMLElement)
}

/** Puts `item` before the row that stands at `place` among `others`, or at the end of the list. */
function putAt(list: HTMLElement, others: readonly HTMLElement[], place: number, item: Element) {
  list.insertBefore(item, others[place] ?? null)
}

function number(rows: readonly HTMLElement[]): void {
  for (let [index, row] of rows.entries()) {
    let position = row.querySelector(`[${ORDER_POSITION_ATTRIBUTE}]`)
    if (position !== null) position.textContent = String(index + 1)
  }
}

function placeFieldOf(form: HTMLFormElement): HTMLInputElement | null {
  let field = form.elements.namedItem(ORDER_PLACE_FIELD)
  return field instanceof HTMLInputElement ? field : null
}

/** Runs `change` and lets every row it moved slide to its new place, at once with less motion. */
function makeRoom(rows: readonly HTMLElement[], change: () => void): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  let before = rows.map((row) => row.getBoundingClientRect().top)
  for (let row of rows) for (let animation of row.getAnimations()) animation.cancel()
  change()
  let moves = rows.map((row, index) => before[index]! - row.getBoundingClientRect().top)
  for (let [index, row] of rows.entries()) {
    if (moves[index] === 0) continue
    row.animate([{ transform: `translateY(${moves[index]}px)` }, { transform: 'none' }], {
      duration: MAKE_ROOM_MS,
      easing: 'ease-out',
    })
  }
}

/**
 * Dragging in an `OrderingList`, by the grip alone and by a pointer alone, so a finger beside the
 * grip still scrolls the page. The row follows the pointer, a dashed place shows where it lands and
 * the numbers already say the new order; near the window's edge the page scrolls by itself. Esc,
 * or letting go where the row stood, sends nothing.
 *
 * Letting go elsewhere puts the row there, gives it the focus and sends its own form with the place
 * in it, so a drag is saved, refused and announced as a press of its buttons is. While a move of
 * the list is being saved no other starts, since it would come from an order that is just changing,
 * and after a moment the system's line runs along the list's top edge. A move whose answer does not
 * come puts the row back; what the page says then is `PageChangeFailure`'s.
 *
 * Without the browser runtime the form is sent as any other.
 */
export const OrderDrag = clientEntry(
  import.meta.url,
  function OrderDrag(handle: Handle<{ listId: string }>) {
    let press: Press | null = null
    let drag: Drag | null = null
    /* The form of the move being saved. */
    let form: HTMLFormElement | null = null
    /* The page change that saves it. */
    let saving: Promise<unknown> = Promise.resolve()
    /* Takes back what a drag did to the list before its answer came. */
    let putBack: (() => void) | null = null
    let isWaiting = false
    let timer: ReturnType<typeof setTimeout> | undefined

    function lift({ list, row, ...pressed }: Press): Drag {
      let rows = rowsOf(list)
      let slot = document.createElement('li')
      slot.setAttribute('aria-hidden', 'true')
      slot.setAttribute('data-order-slot', '')
      slot.style.height = `${row.offsetHeight}px`
      let from = rows.indexOf(row)
      let lifted: Drag = {
        ...pressed,
        frame: 0,
        from,
        heights: rows.map(({ offsetHeight }) => offsetHeight),
        list,
        place: from,
        row,
        rows,
        slot,
        startTop: row.offsetTop,
      }
      row.before(slot)
      row.setAttribute('data-lifted', '')
      list.setAttribute('data-dragging', '')
      return lifted
    }

    function follow(dragged: Drag): void {
      let { from, heights, list, pointerY, row, rows, slot, startTop, startY } = dragged
      let wanted = startTop + pointerY + window.scrollY - startY
      let top = Math.min(Math.max(wanted, 0), lowestTop(heights, from))
      row.style.top = `${top}px`
      let place = landingPlace(heights, from, top)
      if (place === dragged.place) return
      dragged.place = place
      let others = rows.toSpliced(from, 1)
      makeRoom(others, () => putAt(list, others, place, slot))
      number(others.toSpliced(place, 0, row))
    }

    function scroll(): void {
      if (drag === null) return
      let { bottom, top } = drag.list.getBoundingClientRect()
      let step = scrollStep({
        bottom,
        pointer: drag.pointerY,
        top,
        windowHeight: window.innerHeight,
      })
      if (step !== 0) window.scrollBy({ behavior: 'instant', top: step })
      follow(drag)
      drag.frame = requestAnimationFrame(scroll)
    }

    /** The list as the server drew it, with nothing under the pointer. */
    function release(): Drag | null {
      let released = drag
      press = null
      drag = null
      if (released === null) return null
      cancelAnimationFrame(released.frame)
      released.slot.remove()
      released.row.removeAttribute('data-lifted')
      released.row.style.removeProperty('top')
      released.list.removeAttribute('data-dragging')
      number(released.rows)
      return released
    }

    function drop(): void {
      let dropped = release()
      if (dropped === null || dropped.place === dropped.from) return
      let { from, list, place, row, rows } = dropped
      let rowForm = row.querySelector('form')
      let field = rowForm === null ? null : placeFieldOf(rowForm)
      if (rowForm === null || field === null) return

      let others = rows.toSpliced(from, 1)
      putAt(list, others, place, row)
      number(others.toSpliced(place, 0, row))
      row.focus({ preventScroll: true })
      putBack = () => {
        let hasFocus = row.contains(document.activeElement)
        putAt(list, others, from, row)
        number(rows)
        if (hasFocus) row.focus({ preventScroll: true })
      }
      field.value = String(place)
      rowForm.requestSubmit()
    }

    function isInList(node: EventTarget | null): boolean {
      let list = document.getElementById(handle.props.listId)
      return node instanceof Node && list !== null && list.contains(node)
    }

    function save(event: SubmitEvent): void {
      if (!isInList(event.target) || event.defaultPrevented) return
      /* A press at the list's end moves nothing, so there is nothing to send. */
      if (form !== null || event.submitter?.getAttribute('aria-disabled') === 'true') {
        event.preventDefault()
        return
      }
      form = event.target as HTMLFormElement
      timer = setTimeout(() => {
        isWaiting = true
        handle.update()
      }, WAIT_DELAY_MS)
    }

    function end(): void {
      clearTimeout(timer)
      if (form === null) return
      /* A press of a button sends the same form without a place. */
      let field = placeFieldOf(form)
      if (field !== null) field.value = ''
      form = null
      showWhereFocusIs()
      if (!isWaiting) return
      isWaiting = false
      handle.update()
    }

    /** The button or the row with focus may have moved out of the window with its item. */
    function showWhereFocusIs(): void {
      let focused = document.activeElement
      if (isInList(focused)) focused?.scrollIntoView({ block: 'nearest' })
      focusMarked()
    }

    /**
     * When the item with focus went meanwhile, focus lands where the page marked it, which a form
     * that keeps its focus over the page change turns off (`data-rmx-reset-focus`).
     */
    function focusMarked(): void {
      if (document.activeElement !== document.body) return
      document.querySelector<HTMLElement>('[autofocus]')?.focus()
    }

    watchOwnWaitEnd(handle, { end, form: () => form })

    if (typeof window !== 'undefined') {
      let { signal } = handle
      let follows = (event: PointerEvent) => event.pointerId === (drag ?? press)?.pointerId

      document.addEventListener(
        'pointerdown',
        (event) => {
          /* With Ctrl a Mac opens the context menu. */
          if (event.button !== 0 || event.ctrlKey || !event.isPrimary || form !== null) return
          let grip = (event.target as Element | null)?.closest(`[${ORDER_GRIP_ATTRIBUTE}]`)
          let row = grip?.closest('li')
          let list = row?.parentElement
          if (!grip || !row || !list || !isInList(grip)) return
          grip.setPointerCapture(event.pointerId)
          press = {
            grip,
            list,
            pointerId: event.pointerId,
            pointerY: event.clientY,
            row,
            startY: event.clientY + window.scrollY,
          }
        },
        { signal },
      )
      document.addEventListener(
        'pointermove',
        (event) => {
          if (!follows(event)) return
          if (event.buttons === 0) {
            /* It was let go where the page does not hear of it. */
            release()
          } else if (drag !== null) {
            drag.pointerY = event.clientY
          } else if (
            press !== null &&
            Math.abs(event.clientY + window.scrollY - press.startY) >= LIFT_AFTER
          ) {
            drag = lift({ ...press, pointerY: event.clientY })
            drag.frame = requestAnimationFrame(scroll)
          }
        },
        { signal },
      )
      document.addEventListener(
        'pointerup',
        (event) => {
          if (!follows(event)) return
          /* The last move may not have been drawn yet. */
          if (drag !== null) follow(Object.assign(drag, { pointerY: event.clientY }))
          drop()
        },
        { signal },
      )
      /* The system took the pointer, for a gesture of its own or a window over this one. */
      for (let lost of ['pointercancel', 'lostpointercapture'] as const) {
        document.addEventListener(lost, (event) => follows(event) && release(), { signal })
      }
      document.addEventListener(
        'keydown',
        (event) => {
          if (drag === null || event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          release()
        },
        { capture: true, signal },
      )
      document.addEventListener('submit', save, { capture: true, signal })
      window.addEventListener(
        'rmx:navigation',
        (event) => {
          release()
          if (form !== null && event.element === form) saving = event.finished
          let undo = putBack
          putBack = null
          if (undo === null || event.element !== form) return
          event.finished.then((stopped) => stopped.aborted && undo(), undo)
        },
        { signal },
      )
      /* Sent without the runtime, the page may come back from the browser's cache still waiting. */
      window.addEventListener('pageshow', (event) => event.persisted && end(), { signal })
      signal.addEventListener('abort', () => {
        clearTimeout(timer)
        release()
        /* The answer has no list any more, so this island goes before its page stands. */
        if (form !== null) saving.then(focusMarked, focusMarked)
      })
    }

    return () =>
      isWaiting ? (
        <span aria-hidden="true" style={LINE_CLIP}>
          <WaitLine place="edge" />
        </span>
      ) : null
  },
)
