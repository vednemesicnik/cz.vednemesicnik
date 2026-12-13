import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { figureParts } from './figure-parts.ts'
import { type Counts, EASING, roll, type Turn } from './roll.ts'

/** Everything a `<span>` takes but a class and children, since the number is the content. */
export type RollingNumberProps = Omit<Props<'span'>, 'children' | 'class'> & {
  /** How the number is written: a currency, decimal places, a percentage. */
  format?: Intl.NumberFormatOptions
  /** The language the number is written in, one that reads from left to right. */
  locale?: string
  value: number
}

/* Leading zeros drawn and hidden, so a number up to 9 999 999 grows and shrinks smoothly. */
const RESERVED_PLACES = 7

/* Longer than the design system's `--transition-slow` (300 ms), in which the digits only flash. The
   last third is the spring settling. */
const DURATION = '1000ms'
/* A wheel that waits for the one below it brings an easing of its own (`roll.ts`). */
const TURNING = `${DURATION} var(--rolling-number-turning, ${EASING})`
const OPENING = `${DURATION} var(--rolling-number-opening, ${EASING})`
const SHOWING = `${DURATION} var(--rolling-number-showing, ${EASING})`

/* The hidden text is positioned, and stays with its number. */
const rootStyle = css({ display: 'inline-block', position: 'relative' })

/* Out of a selection, so a copied number comes once, from the hidden text. */
const figureStyle = css({
  alignItems: 'baseline',
  display: 'inline-flex',
  fontVariantNumeric: 'tabular-nums',
  userSelect: 'none',
  whiteSpace: 'pre',
})

/*
 * A window one line high over a column of digits. The second zero follows the nine, so the wheel
 * turns over it without a jump. `--rolling-number-position` is registered as a number in
 * `../styles.css`, because `@property` cannot stand in a `css()`; a browser without it shows the
 * new digit at once. `0.75em` is wider than a digit, so it only bounds the transition.
 *
 * A digit fades at the window's edges. The fade takes the blank above and below a digit and no
 * more, so one that stands still is never touched.
 */
const wheelStyle = css({
  '--rolling-number-fade': 'max(0px, (1lh - 0.75em) / 2)',
  display: 'inline-flex',
  height: '1lh',
  maskImage:
    'linear-gradient(transparent, #000 var(--rolling-number-fade), #000 calc(100% - var(--rolling-number-fade)), transparent)',
  maxWidth: '0.75em',
  overflow: 'clip',
  '&::before': {
    content: String.raw`"0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9\A 0"`,
    translate: '0 calc(mod(var(--rolling-number-position), 10) * -1lh)',
  },
  '&[data-hidden]': { maxWidth: 0, opacity: 0 },
  '@media (prefers-reduced-motion: no-preference)': {
    transition: `--rolling-number-position ${TURNING}, max-width ${OPENING}, opacity ${SHOWING}`,
  },
})

const separatorStyle = css({
  maxWidth: '0.5em',
  '&[data-hidden]': { maxWidth: 0, opacity: 0 },
  '@media (prefers-reduced-motion: no-preference)': {
    transition: `max-width ${OPENING}, opacity ${SHOWING}`,
  },
})

/**
 * A number whose digits roll to the new value when it changes, as on a mechanical counter: up as
 * it rises, down as it falls, a place turning over when the one below it passes 9. A screen reader
 * and a copied selection get the number as plain text.
 *
 * It rolls where the browser keeps it between two values, so inside an island that updates it. On
 * a page the server draws it stands still.
 */
export function RollingNumber(handle: Handle<RollingNumberProps>) {
  let places = RESERVED_PLACES
  let counts: Counts | null = null
  let positions = new Map<number, number>()
  let turns = new Map<number, Turn>()

  function turnTo(next: Counts): void {
    if (counts !== null) turns = roll(counts, next)
    for (let [place, count] of next) {
      /* A place the last number did not write is drawn anew, at its digit. */
      let position = counts?.has(place) ? positions.get(place) : undefined
      let steps = turns.get(place)?.steps ?? 0
      positions.set(place, position === undefined ? count % 10 : position + steps)
    }
    counts = next
  }

  return () => {
    let { format, locale = 'cs-CZ', mix, value, ...attributes } = handle.props
    let figure = figureParts(value, locale, format, places)
    places = Math.max(places, figure.places)
    turnTo(figure.counts)

    return (
      <span {...attributes} data-rolling-number="" mix={[rootStyle, mix]}>
        <span class="vdm-sr-only">{figure.text}</span>
        <span aria-hidden="true" mix={figureStyle}>
          {figure.parts.map((part) => {
            if (part.kind === 'symbol') return <span key={part.key}>{part.text}</span>

            let hidden = part.isHidden ? '' : undefined
            let turn = turns.get(part.place)
            if (part.kind === 'separator') {
              return (
                <span
                  data-hidden={hidden}
                  key={part.key}
                  mix={separatorStyle}
                  style={{
                    '--rolling-number-opening': turn?.opening,
                    '--rolling-number-showing': turn?.showing,
                  }}
                >
                  {part.text}
                </span>
              )
            }

            return (
              <span
                data-hidden={hidden}
                key={part.key}
                mix={wheelStyle}
                style={{
                  '--rolling-number-opening': turn?.opening,
                  '--rolling-number-position': positions.get(part.place),
                  '--rolling-number-showing': turn?.showing,
                  '--rolling-number-turning': turn?.turning,
                }}
              />
            )
          })}
        </span>
      </span>
    )
  }
}
