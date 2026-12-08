import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type HistoryItemProps = {
  /** The event, a change written as old → new. */
  children?: RemixNode
  /** When, as the page words it: _2. 12. 2026, 18:05_. */
  time: string
  /** Who did it, after a middle dot; none for what nobody did by hand. */
  who?: string
}

/* The design system's `.vdm-history__item`: the time in a fixed 170 px column, above the event
   where the history is narrower than 480 px. */
const itemStyle = css({
  display: 'grid',
  gap: '12px',
  gridTemplateColumns: '170px minmax(0, 1fr)',
  padding: '6px 0',

  '@container (max-width: 479.98px)': { gap: 0, gridTemplateColumns: 'minmax(0, 1fr)' },
})

const timeStyle = css({
  color: 'var(--text-tertiary)',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
})

/* A word with no space, a person shown by address up to 254 characters, breaks anywhere rather
   than running out of the row; the line still breaks at a space first (4 Dec 2026). */
const eventStyle = css({
  color: 'var(--text-primary)',
  minWidth: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',
})

const whoStyle = css({ color: 'var(--text-secondary)' })

/** One event of a `History`: when, what, and who did it. */
export function HistoryItem(handle: Handle<HistoryItemProps>) {
  return () => {
    let { children, time, who } = handle.props
    return (
      <li data-history-item="" mix={itemStyle}>
        <span data-history-time="" mix={timeStyle}>
          {time}
        </span>
        <span data-history-event="" mix={eventStyle}>
          {children}
          {who === undefined ? null : <span data-history-who="" mix={whoStyle}>{` · ${who}`}</span>}
        </span>
      </li>
    )
  }
}
