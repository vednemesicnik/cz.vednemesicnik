import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type VoteDatesProps = {
  /** A `VoteRow` for each date. */
  children: RemixNode
  /** `SEČ` or `SELČ` when every date is in it; `null` when each date says its own (`13k`). */
  zone: string | null
}

const boxStyle = css({
  backgroundColor: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
})

/* As quiet as the times under it, which it belongs to (copy thread `24y6gr4w`). */
const zoneStyle = css({
  borderBottom: '1px solid var(--border)',
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  margin: 0,
  padding: '10px 16px',
})

/**
 * The box of the dates to vote on (`13a`), opened by the zone their times are in, for a reader who
 * may be abroad. The group takes its name from that row, so a screen reader hears the zone once; a
 * box without the row has no name to give and is no group.
 */
export function VoteDates(handle: Handle<VoteDatesProps>) {
  let zoneId = `vote-dates-zone-${handle.id}`

  return () => {
    let { children, zone } = handle.props
    if (zone === null) return <div mix={boxStyle}>{children}</div>
    return (
      <div aria-labelledby={zoneId} mix={boxStyle} role="group">
        <p id={zoneId} mix={zoneStyle}>{tied`Časy v ${zone}`}</p>
        {children}
      </div>
    )
  }
}
