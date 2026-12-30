import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { Disclosure } from '../disclosure/component.tsx'
import { PersonName, type PersonNameProps } from '../person-name/component.tsx'

export type HistoryItemProps = {
  /** The event, a change written as old → new. */
  children?: RemixNode
  /** The second line of the same event: whom else it touched, so nobody reads them as `who`. */
  detail?: RemixNode
  /** A text the event carries, closed under a summary that names it: a former wording, a reason. */
  more?: { summary: string; text: RemixNode }
  /** When, as the page words it: _2. 12. 2026, 18:05_. */
  time: string
  /** Who did it, after a middle dot: a person, or the source of what nobody did by hand. */
  who?: PersonNameProps | string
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

const detailStyle = css({ color: 'var(--text-secondary)', display: 'block', marginTop: '2px' })

const textStyle = css({
  background: 'var(--bg-secondary)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-secondary)',
  margin: '0 0 6px',
  padding: '10px 12px',
  whiteSpace: 'pre-line',
})

/** One event of a `History`: when, what, who did it, and what else belongs to it. */
export function HistoryItem(handle: Handle<HistoryItemProps>) {
  return () => {
    let { children, detail, more, time, who } = handle.props
    let event = (
      <>
        {children}
        {who === undefined ? null : (
          <span data-history-who="" mix={whoStyle}>
            {' · '}
            {typeof who === 'string' ? who : <PersonName {...who} />}
          </span>
        )}
        {detail === undefined ? null : (
          <span data-history-detail="" mix={detailStyle}>
            {detail}
          </span>
        )}
      </>
    )
    return (
      <li data-history-item="" mix={itemStyle}>
        <span data-history-time="" mix={timeStyle}>
          {time}
        </span>
        {/* A `<details>` may not stand inside a `<span>`. */}
        {more === undefined ? (
          <span data-history-event="" mix={eventStyle}>
            {event}
          </span>
        ) : (
          <div data-history-event="" mix={eventStyle}>
            {event}
            <Disclosure data-history-more="" summary={more.summary} variant="quiet">
              <p mix={textStyle}>{more.text}</p>
            </Disclosure>
          </div>
        )}
      </li>
    )
  }
}
