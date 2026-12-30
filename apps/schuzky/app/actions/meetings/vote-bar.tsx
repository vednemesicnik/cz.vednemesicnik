import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { SlotTotals } from '../../domain/votes.ts'

const barStyle = css({ display: 'flex', gap: '2px', height: '8px' })

/* As wide as its share of the invited, and never so narrow that one vote among sixty is lost. */
const partStyle = css({
  borderRadius: '2px',
  boxSizing: 'border-box',
  minWidth: '3px',
  '&[data-part="yes"]': { backgroundColor: 'var(--success)' },
  '&[data-part="maybe"]': { backgroundColor: 'var(--warning)' },
  '&[data-part="no"]': { backgroundColor: 'var(--border-strong)' },
  '&[data-part="unvoted"]': { border: '1px solid var(--border-on-tint)' },
})

/**
 * A date's votes across everybody invited (`40b`), an outline for who has not voted. A screen reader
 * skips it, since the same counts stand under it in words.
 */
export function VoteBar(handle: Handle<{ totals: SlotTotals; unvoted: number }>) {
  return () => {
    let { totals, unvoted } = handle.props
    let parts = [
      ['yes', totals.yes],
      ['maybe', totals.maybe],
      ['no', totals.no],
      ['unvoted', unvoted],
    ] as const
    return (
      <div aria-hidden="true" mix={barStyle}>
        {parts
          .filter(([, count]) => count > 0)
          .map(([part, count]) => (
            <span data-part={part} mix={partStyle} style={{ flex: `${count} 1 0px` }} />
          ))}
      </div>
    )
  }
}
