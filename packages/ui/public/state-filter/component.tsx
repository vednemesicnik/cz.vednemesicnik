import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { IconChevronLeft } from '../icon-chevron-left/component.tsx'
import { IconChevronRight } from '../icon-chevron-right/component.tsx'
import { StateFilterPick, type StateFilterPickProps } from '../state-filter-pick/component.tsx'
import { stateFilterCountStyle, stateFilterItemStyle } from '../state-filter-style.ts'

export type StateFilterItem = {
  /** What the choice will show; left out where the number says nothing, as beside _Všechny_. */
  count?: number
  /** The count waits on whoever reads it, in the design system's ink for that (`!`). */
  isWaiting?: boolean
  href: string
  isActive: boolean
  label: string
}

export type StateFilterProps = {
  items: readonly StateFilterItem[]
  /** The accessible name of the `<nav>`: what the filter narrows, as _Stav_ or _Druh položky_. */
  label: string
  /** A last item that picks several values at once, as _Řešitelé_ of a board. */
  pick?: StateFilterPickProps
}

/** Up to this much past an edge is the outer item's own padding: nothing is hidden there. */
const SLACK = 12

/** The width of the fade, kept clear beside the chosen item. */
const FADE = 24

/** How much of the row a step button moves it by. */
const STEP = 0.8

const HAS_MOUSE = '@media (hover: hover) and (pointer: fine)'

/* The design system's `.vdm-statefilter`: the frame carries the tint, the fades and the pick's
   panel. A shade and a square corner say on which side the row goes on (`data-start`,
   `data-end`); with a mouse the step buttons stand there instead. */
const frameStyle = css({
  backgroundColor: 'var(--bg-tertiary)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  lineHeight: 1.4,
  maxWidth: '100%',
  minWidth: 0,
  position: 'relative',
  whiteSpace: 'nowrap',

  '&::before, &::after': {
    content: '""',
    insetBlock: 0,
    opacity: 0,
    pointerEvents: 'none',
    position: 'absolute',
    width: `${FADE}px`,
    zIndex: 2,
  },
  '&::before': {
    background:
      'linear-gradient(to right, var(--border-hover), transparent 8px), linear-gradient(to right, var(--bg-tertiary), transparent)',
    left: 0,
  },
  '&::after': {
    background:
      'linear-gradient(to left, var(--border-hover), transparent 8px), linear-gradient(to left, var(--bg-tertiary), transparent)',
    right: 0,
  },
  '&[data-start]::before, &[data-end]::after': { opacity: 1 },
  '&[data-start]': { borderBottomLeftRadius: 0, borderTopLeftRadius: 0 },
  '&[data-end]': { borderBottomRightRadius: 0, borderTopRightRadius: 0 },

  [HAS_MOUSE]: {
    '&[data-start], &[data-end]': { borderRadius: 'var(--radius-lg)' },
    '&::before': {
      background: 'linear-gradient(to right, var(--bg-tertiary), transparent)',
      left: '28px',
    },
    '&::after': {
      background: 'linear-gradient(to left, var(--bg-tertiary), transparent)',
      right: '28px',
    },
  },
})

/* `__scroller`. Never positioned, masked, transformed or contained, so that the pick's panel hangs
   from the frame. A row that runs right to left starts at its right edge: with one of the last
   two items chosen the choice is in sight before any script, and the track keeps the order. */
const scrollerStyle = css({
  borderRadius: 'inherit',
  flex: '0 1 auto',
  minWidth: 0,
  overflowX: 'auto',
  overflowY: 'hidden',
  overscrollBehaviorX: 'contain',
  scrollPaddingInline: `${FADE}px`,
  scrollbarWidth: 'none',

  '&[data-opens-at-end]': { direction: 'rtl' },
  '@media (scripting: none)': { scrollbarWidth: 'thin' },
  '@media (prefers-reduced-motion: no-preference)': { scrollBehavior: 'smooth' },
})

/* `__track`: the 3 px around the items are inside what scrolls, so it never cuts a focus ring. */
const trackStyle = css({
  boxSizing: 'border-box',
  direction: 'ltr',
  display: 'flex',
  gap: '2px',
  padding: '3px',
  width: 'max-content',
})

/* `__step`: only for a mouse, whose wheel does not scroll sideways. */
const stepStyle = css({
  alignItems: 'center',
  backgroundColor: 'transparent',
  border: 0,
  borderRadius: 'var(--radius-lg)',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  display: 'none',
  flex: 'none',
  justifyContent: 'center',
  padding: 0,
  width: '28px',

  '&:hover': { color: 'var(--text-primary)' },
  '&[aria-disabled="true"]': {
    color: 'var(--text-tertiary)',
    cursor: 'default',
    opacity: 0.5,
  },
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },

  [HAS_MOUSE]: { display: 'inline-flex' },
})

/** Where the row stands: whether it has more than fits, and on which sides the rest waits. */
type Overflow = { hasEnd: boolean; hasStart: boolean; isWider: boolean }

/**
 * The design system's `StateFilter` as links: each item is an address, so a filter can be
 * bookmarked and the back button undoes it (Publikace `11a`, _Volba, v adrese_; Žádosti `20b`).
 * It is one line at every width: what does not fit scrolls sideways, and only the row does
 * (Úkoly `11f`, `11g`).
 *
 * An island for what CSS cannot tell: whether the row goes on and where, and the chosen item
 * brought into sight when the choice moves. Choosing, scrolling and the pick work without it.
 */
export const StateFilter = clientEntry(
  import.meta.url,
  function StateFilter(handle: Handle<StateFilterProps>) {
    let scroller: HTMLElement | null = null
    let track: HTMLElement | null = null
    let before: HTMLElement | null = null
    let after: HTMLElement | null = null
    let isLive = false
    let overflow: Overflow = { hasEnd: false, hasStart: false, isWider: false }
    let shown = chosenText(handle.props)

    handle.queueTask(() => {
      if (scroller === null || track === null) return
      /* The row may have opened at its end: it stays there and scrolls left to right from now on. */
      let left = scroller.getBoundingClientRect().left - track.getBoundingClientRect().left
      isLive = true
      scroller.removeAttribute('data-opens-at-end')
      scroller.scrollTo({ behavior: 'instant', left })
      let sizes = new ResizeObserver(measure)
      sizes.observe(scroller)
      sizes.observe(track)
      handle.signal.addEventListener('abort', () => sizes.disconnect(), { once: true })
      measure()
      revealChosen('instant')
    })

    function measure(): void {
      if (scroller === null || track === null) return
      let hidden = scroller.scrollWidth - scroller.clientWidth
      /* The buttons' own width counts as free, or they would keep the row too long for itself. */
      let steps = (before?.offsetWidth ?? 0) + (after?.offsetWidth ?? 0)
      let next = {
        hasEnd: hidden - scroller.scrollLeft > SLACK,
        hasStart: scroller.scrollLeft > SLACK,
        isWider: track.offsetWidth - scroller.clientWidth - steps > SLACK,
      }
      let isSame =
        next.hasEnd === overflow.hasEnd &&
        next.hasStart === overflow.hasStart &&
        next.isWider === overflow.isWider
      if (isSame) return
      let hasNewSteps = next.isWider !== overflow.isWider
      overflow = next
      handle.update()
      if (hasNewSteps) handle.queueTask(() => revealChosen('instant'))
    }

    /** Moves the row only as far as the item needs to stand clear of the fades. */
    function reveal(item: Element, behavior: ScrollBehavior): void {
      if (scroller === null) return
      let row = scroller.getBoundingClientRect()
      let { left, right } = item.getBoundingClientRect()
      let by = 0
      if (left < row.left + FADE) by = left - row.left - FADE
      else if (right > row.right - FADE) by = right - row.right + FADE
      if (by !== 0) scroller.scrollBy({ behavior, left: by })
    }

    function revealChosen(behavior: ScrollBehavior): void {
      let item = track?.querySelector('[aria-current="true"]')
      if (item) reveal(item, behavior)
    }

    function step(direction: -1 | 1): void {
      if (scroller === null) return
      scroller.scrollBy({ left: direction * scroller.clientWidth * STEP })
    }

    return () => {
      let { items, label, pick } = handle.props
      let chosen = chosenItem(handle.props)
      let next = chosenText(handle.props)
      if (next !== shown) {
        shown = next
        handle.queueTask(() => revealChosen('auto'))
      }
      let last = items.length + (pick === undefined ? 0 : 1) - 1

      return (
        <nav
          aria-label={label}
          data-end={overflow.hasEnd ? '' : undefined}
          data-start={overflow.hasStart ? '' : undefined}
          mix={frameStyle}
        >
          {overflow.isWider ? (
            <button
              aria-disabled={overflow.hasStart ? undefined : 'true'}
              aria-label="Posunout doleva"
              key="before"
              mix={[
                stepStyle,
                on('click', () => step(-1)),
                ref((node, signal) => {
                  before = node as HTMLElement
                  signal.addEventListener('abort', () => (before = null), { once: true })
                }),
              ]}
              type="button"
            >
              <IconChevronLeft />
            </button>
          ) : null}
          <div
            data-opens-at-end={!isLive && chosen >= last - 1 ? '' : undefined}
            key="row"
            mix={[
              scrollerStyle,
              on('scroll', measure),
              /* A browser may leave an item that is partly in sight where it is, its ring cut. */
              on('focusin', (event) => {
                let item = (event.target as Element).closest('a, summary')
                if (item?.matches(':focus-visible') === true) reveal(item, 'instant')
              }),
              ref((node) => {
                scroller = node as HTMLElement
              }),
            ]}
          >
            <div
              mix={[
                trackStyle,
                ref((node) => {
                  track = node as HTMLElement
                }),
              ]}
            >
              {items.map((item) => (
                <a
                  aria-current={item.isActive ? 'true' : undefined}
                  data-rmx-reset-focus="false"
                  data-rmx-reset-scroll="false"
                  href={item.href}
                  mix={stateFilterItemStyle}
                >
                  {item.label}
                  {item.count === undefined ? null : (
                    <span
                      data-attention={item.isWaiting === true && item.count > 0 ? '' : undefined}
                      mix={stateFilterCountStyle}
                    >
                      {item.count}
                    </span>
                  )}
                </a>
              ))}
              {pick === undefined ? null : (
                <StateFilterPick {...pick} onReveal={(item) => reveal(item, 'auto')} />
              )}
            </div>
          </div>
          {overflow.isWider ? (
            <button
              aria-disabled={overflow.hasEnd ? undefined : 'true'}
              aria-label="Posunout doprava"
              key="after"
              mix={[
                stepStyle,
                on('click', () => step(1)),
                ref((node, signal) => {
                  after = node as HTMLElement
                  signal.addEventListener('abort', () => (after = null), { once: true })
                }),
              ]}
              type="button"
            >
              <IconChevronRight />
            </button>
          ) : null}
        </nav>
      )
    }
  },
)

/** The choice as the row shows it: another person picked makes the same item another width. */
function chosenText(props: StateFilterProps): string {
  return `${chosenItem(props)} ${props.pick?.chosen?.text ?? ''}`
}

/** Which item holds, from the first; the pick is the last, and nothing chosen is before all. */
function chosenItem({ items, pick }: StateFilterProps): number {
  return pick?.chosen === undefined ? items.findIndex(({ isActive }) => isActive) : items.length
}
