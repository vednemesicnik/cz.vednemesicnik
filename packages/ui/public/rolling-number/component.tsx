import type { Handle, Props } from 'remix/component'
import { css, ref } from 'remix/component'

import { type Figure, figureParts } from './figure-parts.ts'
import { canMove, move, placeOf, type Stage, stand } from './motion.ts'
import { roll } from './roll.ts'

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

/*
 * The hidden text is positioned, and stays with its number.
 *
 * What moves is registered here, so that an animation runs through the values between two numbers
 * and adds to one already running: how far a wheel has turned, in digits, how much of a digit is
 * seen, and how far the digits and the two edges of their mask are from their places. A descriptor
 * is a string, since `css()` leaves a boolean out. Every `var()` of them repeats its initial value,
 * so a browser that registers none still draws the number, only without the roll.
 */
const rootStyle = css({
  '@property --rolling-number-end': {
    inherits: 'false',
    initialValue: '0px',
    syntax: "'<length>'",
  },
  '@property --rolling-number-position': {
    inherits: 'true',
    initialValue: '0',
    syntax: "'<number>'",
  },
  '@property --rolling-number-presence': {
    inherits: 'false',
    initialValue: '1',
    syntax: "'<number>'",
  },
  '@property --rolling-number-shift': {
    inherits: 'false',
    initialValue: '0px',
    syntax: "'<length>'",
  },
  '@property --rolling-number-start': {
    inherits: 'false',
    initialValue: '0px',
    syntax: "'<length>'",
  },
  display: 'inline-block',
  position: 'relative',
})

/* Out of a selection, so a copied number comes once, from the hidden text. The strip reaches past
   the number, over what stands beside it, and takes no click from it. */
const figureStyle = css({
  display: 'inline-block',
  fontVariantNumeric: 'tabular-nums',
  pointerEvents: 'none',
  userSelect: 'none',
  whiteSpace: 'pre',
})

const symbolStyle = css({
  display: 'inline-block',
  translate: 'var(--rolling-number-shift, 0px) 0',
})

/* Kerning would draw the text narrower than the wheels, which stand apart. */
const numberStyle = css({ display: 'inline-block', fontKerning: 'none', position: 'relative' })

/* The number as text takes the room, so the digits can move over it and nothing is laid out again
   while they do. */
const roomStyle = css({ visibility: 'hidden' })

/*
 * The digits in one row, the hidden zeros in their places before them, hung by the end of the
 * number. They move together, and the mask's edges move over them: a digit that comes or goes is
 * wiped in or out at the side.
 *
 * Every edge is soft, and none touches a number that stands still. The sides fade in half an `em`
 * added around the number; above and below a digit there is a blank, and the fade takes no more.
 * `--rolling-number-width` is there once the number has moved, the hidden zeros being transparent
 * until then.
 */
const stripStyle = css({
  '--rolling-number-blank': 'max(0px, (1lh - 0.75em) / 2)',
  display: 'inline-flex',
  maskComposite: 'intersect',
  maskImage: `linear-gradient(to left,
    transparent calc(var(--rolling-number-end, 0px) * -1),
    #000 calc(0.5em - var(--rolling-number-end, 0px)),
    #000 calc(0.5em + var(--rolling-number-width, 100%) - var(--rolling-number-start, 0px)),
    transparent calc(1em + var(--rolling-number-width, 100%) - var(--rolling-number-start, 0px))),
    linear-gradient(transparent, #000 var(--rolling-number-blank), #000 calc(100% - var(--rolling-number-blank)), transparent)`,
  overflow: 'clip',
  paddingInline: '0.5em',
  position: 'absolute',
  right: '-0.5em',
  top: 0,
  translate: 'var(--rolling-number-shift, 0px) 0',
})

/*
 * A column of digits behind the strip's one line. The second zero follows the nine, so the wheel
 * turns over it without a jump.
 */
const wheelStyle = css({
  height: '1lh',
  opacity: 'var(--rolling-number-presence, 1)',
  '&::before': {
    content: String.raw`"0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9\A 0"`,
    display: 'block',
    translate: '0 calc(mod(var(--rolling-number-position, 0), 10) * -1lh)',
  },
  '&[data-hidden]': { '--rolling-number-presence': 0 },
})

const separatorStyle = css({
  opacity: 'var(--rolling-number-presence, 1)',
  '&[data-hidden]': { '--rolling-number-presence': 0 },
  '&[data-unused]': { display: 'none' },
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
  let drawn: Figure | null = null
  let positions = new Map<number, number>()
  let figureElement: HTMLElement | null = null
  let numberElement: HTMLElement | null = null

  /** Turns every wheel on to its digit in the next number, the way it will roll there. */
  function turnTo(next: Figure): void {
    let turns = drawn === null ? null : roll(drawn.counts, next.counts)
    for (let [place, count] of next.counts) {
      /* A place the last number did not write is drawn anew, at its digit. */
      let position = drawn?.counts.has(place) ? positions.get(place) : undefined
      let steps = turns?.get(place)?.steps ?? 0
      positions.set(place, position === undefined ? count % 10 : position + steps)
    }
  }

  /** Measures the number still on the page, and rolls it once the next one is drawn. */
  function rollTo(next: Figure): void {
    if (drawn === null || drawn.text === next.text) return
    if (figureElement === null || numberElement === null) return
    if (!canMove()) {
      stand(numberElement)
      return
    }
    let stage: Stage = { figure: figureElement, number: numberElement }
    let before = drawn
    let from = placeOf(stage)
    handle.queueTask(() => move(stage, before, next, from))
  }

  return () => {
    let { format, locale = 'cs-CZ', mix, value, ...attributes } = handle.props
    let figure = figureParts(value, locale, format, places)
    places = Math.max(places, figure.places)
    turnTo(figure)
    rollTo(figure)
    drawn = figure

    return (
      <span {...attributes} data-rolling-number="" mix={[rootStyle, mix]}>
        <span class="vdm-sr-only">{figure.text}</span>
        <span
          aria-hidden="true"
          mix={[
            figureStyle,
            ref((node) => {
              figureElement = node
            }),
          ]}
        >
          <span data-rolling-number-symbol="leading" mix={symbolStyle}>
            {figure.leading}
          </span>
          <span
            mix={[
              numberStyle,
              ref((node) => {
                numberElement = node
              }),
            ]}
          >
            <span mix={roomStyle}>
              <span data-rolling-number-whole="">{figure.whole}</span>
              {figure.fraction}
            </span>
            <span data-rolling-number-strip="" mix={stripStyle}>
              {figure.parts.map((part) => {
                if (part.kind === 'decimal') return <span key={part.key}>{part.text}</span>

                let hidden = part.isHidden ? '' : undefined
                if (part.kind === 'separator') {
                  return (
                    <span
                      data-hidden={hidden}
                      data-unused={part.isUsed ? undefined : ''}
                      key={part.key}
                      mix={separatorStyle}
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
                    style={{ '--rolling-number-position': positions.get(part.place) }}
                  />
                )
              })}
            </span>
          </span>
          <span data-rolling-number-symbol="trailing" mix={symbolStyle}>
            {figure.trailing}
          </span>
        </span>
      </span>
    )
  }
}
