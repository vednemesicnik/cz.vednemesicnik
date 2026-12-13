import type { Figure } from './figure-parts.ts'
import { EASING, roll } from './roll.ts'

/* Longer than the design system's `--transition-slow` (300 ms), in which the digits only flash. The
   last third is the spring settling. */
const DURATION_MS = 1000

/** The elements of one drawn number that move. */
export type Stage = {
  /** Everything: what is written before the digits, the number and what is written after it. */
  figure: HTMLElement
  /** The room the number takes, laid out by its text and never moved. */
  number: HTMLElement
}

/** Where the number stands in the window: its two edges, and the end of its units. */
type Place = { end: number; start: number; units: number }

/**
 * Whether the number may move: in a window that is seen, for a reader who has not asked for less
 * motion, in a browser that counts a custom property between two values (Firefox from 128).
 */
export function canMove(): boolean {
  return (
    document.visibilityState === 'visible' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    'registerProperty' in CSS
  )
}

/** Reads where the number stands. Nothing that moves is read, so a roll under way does not show. */
export function placeOf({ number }: Stage): Place {
  let whole = number.querySelector('[data-rolling-number-whole]')!
  let { left, right } = number.getBoundingClientRect()
  return { end: right, start: left, units: whole.getBoundingClientRect().right }
}

/**
 * Rolls the digits from the number drawn before to the one drawn now.
 *
 * The page already shows the end of the roll. Each animation adds the way back to where things
 * stood, shrinking to nothing, so one that starts while another runs takes over its speed as well
 * as its place: a number typed digit by digit runs on without a stop. CSS cannot do it, since a
 * transition starts again from rest.
 */
export function move(stage: Stage, before: Figure, after: Figure, from: Place): void {
  let { figure, number } = stage
  let to = placeOf(stage)
  let turns = roll(before.counts, after.counts)
  let drawn = new Map(before.parts.map((part) => [part.key, part]))
  let opening = EASING

  let strip = number.querySelector<HTMLElement>('[data-rolling-number-strip]')!
  for (let [index, part] of after.parts.entries()) {
    let earlier = drawn.get(part.key)
    if (part.kind === 'decimal' || earlier === undefined || earlier.kind === 'decimal') continue
    let element = strip.children[index]!
    let turn = turns.get(part.place)

    if (part.kind === 'digit') {
      add(element, '--rolling-number-position', -(turn?.steps ?? 0), turn?.turning)
    }
    if (part.isHidden !== earlier.isHidden) {
      add(element, '--rolling-number-presence', part.isHidden ? 1 : -1, turn?.showing)
      /* The lowest place that comes or goes is the last one here. Its room is the first needed and
         the last given up, so nobody stands over a digit that is seen. */
      opening = turn?.opening ?? EASING
    }
  }

  /* In `em`, so the edge holds its place when the text is resized. */
  let fontSize = Number.parseFloat(getComputedStyle(number).fontSize)
  number.style.setProperty('--rolling-number-width', `${(to.end - to.start) / fontSize}em`)

  let shift = from.units - to.units
  add(strip, '--rolling-number-shift', `${shift}px`, opening)
  add(strip, '--rolling-number-start', `${from.start - to.start - shift}px`, opening)
  add(strip, '--rolling-number-end', `${from.end - to.end - shift}px`, opening)
  for (let symbol of figure.querySelectorAll('[data-rolling-number-symbol]')) {
    let isLeading = symbol.getAttribute('data-rolling-number-symbol') === 'leading'
    let way = isLeading ? from.start - to.start : from.end - to.end
    add(symbol, '--rolling-number-shift', `${way}px`, opening)
  }
}

/**
 * Lets the number change without a move. The mask forgets how wide the number was, or it would cut
 * one that grew.
 */
export function stand(number: HTMLElement): void {
  number.style.removeProperty('--rolling-number-width')
}

/** Adds to a registered custom property what it has yet to travel, and takes it away in time. */
function add(
  element: Element,
  property: `--rolling-number-${string}`,
  way: number | string,
  easing = EASING,
): void {
  if (Number.parseFloat(String(way)) === 0) return
  let keyframes = { [property]: [String(way), typeof way === 'number' ? '0' : '0px'] }
  element.animate(keyframes, { composite: 'accumulate', duration: DURATION_MS, easing })
}
