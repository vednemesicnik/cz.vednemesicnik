import type { Handle } from 'remix/component'
import { css, on, ref } from 'remix/component'

import { Button } from '../button/component.tsx'
import { checkInputStyle } from '../check-input-style.ts'
import { IconChevronDown } from '../icon-chevron-down/component.tsx'
import { stateFilterCountStyle, stateFilterItemStyle } from '../state-filter-style.ts'

export type StateFilterPickOption = {
  count: number
  /** The word after the count, which only a screen reader hears: `úkoly`. */
  countWord: string
  isChosen: boolean
  label: string
  /** What the address holds for it. */
  value: string
}

export type StateFilterPickProps = {
  /** The address the choice is sent to, by `GET`. */
  action: string
  /** What is chosen, when the pick is the filter that holds, and how many the list then shows. */
  chosen?: { count: number; countLabel: string; text: string }
  /** What the values are, _Řešitelé_: the item's name while nothing is chosen in it. */
  label: string
  /** The query parameter, sent once for each ticked value. */
  name: string
  options: readonly StateFilterPickOption[]
  submitLabel: string
}

/* The design system's `.vdm-statefilter__pick`. It is not positioned, and neither is what scrolls
   around it, so the panel hangs from the filter's frame: the row neither cuts it nor moves it. */
const pickStyle = css({ flex: 'none' })

/* Its `summary`, over the style every item has: as wide as a phone shows whole beside the fade. */
const summaryStyle = css({
  listStyle: 'none',
  maxWidth: 'min(360px, 100vw - 70px)',
  textAlign: 'start',

  '&::-webkit-details-marker': { display: 'none' },
  '& > svg': { flex: 'none' },
  '[open] > &': { color: 'var(--text-primary)' },
  '[open] > & > svg': { rotate: '180deg' },
})

/* `__value`: one line, cut only where the window has no room; the panel has every name whole. */
const valueStyle = css({ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' })

/* `__panel`. */
const panelStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: '10px',
  boxShadow: 'var(--shadow-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-sm)',
  insetBlockStart: 'calc(100% + 6px)',
  insetInlineStart: 0,
  maxWidth: 'calc(100vw - 40px)',
  position: 'absolute',
  whiteSpace: 'normal',
  width: '320px',
  zIndex: 'var(--z-nav-dropdown)',
})

/* `__options`. Positioned, so that the hidden words of the rows scrolled out of it stay in it
   rather than lengthen the page. */
const optionsStyle = css({
  border: 0,
  margin: 0,
  maxHeight: 'min(328px, 50vh)',
  minWidth: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: '6px',
  position: 'relative',
})

/* `__option`. */
const optionStyle = css({
  alignItems: 'start',
  borderRadius: 'var(--radius-md)',
  boxSizing: 'border-box',
  cursor: 'pointer',
  display: 'grid',
  fontVariantNumeric: 'tabular-nums',
  gap: '10px',
  gridTemplateColumns: '16px minmax(0, 1fr) auto',
  lineHeight: 1.4,
  overflowWrap: 'anywhere',
  padding: '8px 10px',

  '&:hover': { backgroundColor: 'var(--bg-tertiary)' },
  '&:has(:focus-visible)': { boxShadow: 'var(--focus-shadow)', position: 'relative', zIndex: 1 },

  '@media (pointer: coarse)': { minHeight: '44px', paddingBlock: '12px' },
})

/* `__submit`. */
const submitStyle = css({ borderTop: '1px solid var(--border)', padding: '10px' })

/**
 * The last item of a `StateFilter`, which draws it: a pick of several values (Úkoly `11c`, `11g`).
 * It opens checkboxes, and _Zobrazit_ sends them in a `GET` form, so the choice is in the address
 * and nothing here waits for the runtime. With it, the panel also closes: on _Esc_, on a press or
 * a focus elsewhere, and once the choice is shown. Ticks nobody confirmed go with it.
 */
export function StateFilterPick(
  handle: Handle<StateFilterPickProps & { onReveal: (item: HTMLElement) => void }>,
) {
  let details: HTMLDetailsElement | null = null
  let form: HTMLFormElement | null = null
  let summary: HTMLElement | null = null
  let outside: AbortController | null = null
  let shown = chosenValues(handle.props.options)
  /** The page change this form started, while it runs. */
  let sending: object | null = null
  handle.signal.addEventListener('abort', () => outside?.abort(), { once: true })
  /* Opened by the browser before the island ran. */
  handle.queueTask(() => {
    if (details?.open === true) opened()
  })
  if (typeof window !== 'undefined') {
    handle.frame.addEventListener(
      'reloadStart',
      (event) => {
        if (form === null || event.element !== form) return
        let sent = {}
        sending = sent
        event.finished
          .then(
            (stopped) => {
              /* Left for something else meanwhile, the pick does not call the focus back. */
              if (stopped.aborted || handle.signal.aborted || details?.open !== true) return
              close({ isFocusKept: true })
            },
            () => {},
          )
          .finally(() => {
            if (sending === sent) sending = null
          })
      },
      { signal: handle.signal },
    )
  }

  function opened(): void {
    if (summary !== null) handle.props.onReveal(summary)
    outside?.abort()
    outside = new AbortController()
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (details?.contains(event.target as Node) === false) close({ isFocusKept: false })
      },
      { signal: outside.signal },
    )
  }

  function close({ isFocusKept }: { isFocusKept: boolean }): void {
    outside?.abort()
    outside = null
    if (details === null) return
    details.open = false
    form?.reset()
    if (!isFocusKept || summary === null) return
    summary.focus()
    /* The focus stops a row already moving to what is chosen, and leaves an item half in sight. */
    handle.props.onReveal(summary)
  }

  return () => {
    let { action, chosen, label, name, options, submitLabel } = handle.props
    let next = chosenValues(options)
    if (next !== shown) {
      shown = next
      /* Chosen another way, as by Back: the open panel belonged to the old choice, and the ticks
         somebody touched do not follow by themselves. */
      if (sending === null) handle.queueTask(() => close({ isFocusKept: false }))
    }

    return (
      <details
        mix={[
          pickStyle,
          on('toggle', () => {
            if (details?.open === true) opened()
            else close({ isFocusKept: false })
          }),
          on('keydown', (event) => {
            if (event.key !== 'Escape' || details?.open !== true) return
            event.preventDefault()
            close({ isFocusKept: true })
          }),
          on('focusout', (event) => {
            let to = (event as FocusEvent).relatedTarget as Node | null
            if (details?.open === true && to !== null && !details.contains(to)) {
              close({ isFocusKept: false })
            }
          }),
          ref((node) => {
            details = node as HTMLDetailsElement
          }),
        ]}
      >
        <summary
          aria-current={chosen === undefined ? undefined : 'true'}
          mix={[
            stateFilterItemStyle,
            summaryStyle,
            ref((node) => {
              summary = node as HTMLElement
            }),
          ]}
        >
          {chosen === undefined ? (
            label
          ) : (
            <>
              <span class="vdm-sr-only">{`${label}: `}</span>
              <span mix={valueStyle}>{chosen.text}</span>
              <span class="vdm-sr-only">{`. ${chosen.countLabel}: `}</span>
              <span mix={stateFilterCountStyle}>{chosen.count}</span>
            </>
          )}
          <IconChevronDown size={14} />
        </summary>
        <form
          action={action}
          data-rmx-reset-focus="false"
          data-rmx-reset-scroll="false"
          method="get"
          mix={[
            panelStyle,
            ref((node) => {
              form = node as HTMLFormElement
            }),
          ]}
        >
          <fieldset mix={optionsStyle}>
            <legend class="vdm-sr-only">{label}</legend>
            {options.map((option) => (
              <label data-check-row="" key={option.value} mix={optionStyle}>
                <input
                  defaultChecked={option.isChosen}
                  mix={checkInputStyle}
                  name={name}
                  type="checkbox"
                  value={option.value}
                />
                <span>{option.label}</span>
                <span mix={stateFilterCountStyle}>
                  {option.count}
                  <span class="vdm-sr-only">{` ${option.countWord}`}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div mix={submitStyle}>
            <Button isFullWidth size="sm" type="submit">
              {submitLabel}
            </Button>
          </div>
        </form>
      </details>
    )
  }
}

function chosenValues(options: readonly StateFilterPickOption[]): string {
  return JSON.stringify(options.filter(({ isChosen }) => isChosen).map(({ value }) => value))
}
