import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'

import type { MeetingStatus } from '../../domain/votes.ts'

export type MeetingRowProps = {
  /** The day under the tag: when a meeting in the archive was cancelled (`11d`). */
  detail?: string
  href: string
  /** The line under the title on a computer. */
  line: string
  /** A sentence under the line, at any width (`11d`). */
  note?: string | null
  /** The same line on a phone, with short dates (`11c`). */
  phoneLine: string
  status: MeetingStatus
  title: string
}

const itemStyle = css({
  borderBottom: '1px solid var(--border)',
  '&:last-child': { borderBottom: 0 },
})

/* The whole row is the link, with nothing else to press inside it (`11a`): the title and the
   line in the first track, the tag beside both. On a phone the row folds (`11c`): the title and
   the tag on top, the line under both, by the grid's areas alone. */
const rowStyle = css({
  alignItems: 'center',
  color: 'inherit',
  display: 'grid',
  fontFamily: 'var(--font-family)',
  gap: '6px 24px',
  gridTemplateAreas: '"title tag" "line tag"',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  padding: '16px 20px',
  textDecoration: 'none',

  '&:hover [data-meeting-title]': { textDecoration: 'underline' },
  '&:focus-visible': {
    borderRadius: 'var(--radius-lg)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  [PHONE]: {
    alignItems: 'start',
    gap: '4px 12px',
    gridTemplateAreas: '"title tag" "line line"',
    padding: '14px 16px',
  },
})

const titleStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  gridArea: 'title',
  lineHeight: 1.4,
  minWidth: 0,
  [PHONE]: { fontSize: '15px' },
})

const lineStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  gridArea: 'line',
  lineHeight: 1.5,
  minWidth: 0,
})

const noteStyle = css({ display: 'block' })

/* Both lines are served and one is shown, by the width: the phone's is shorter, not a cut. */
const wideStyle = css({ [PHONE]: { display: 'none' } })
const narrowStyle = css({ display: 'none', [PHONE]: { display: 'inline' } })

const tagPlace = css({ gridArea: 'tag', justifySelf: 'end' })

/** One meeting of the overview or the archive: its title, its line and its tag (`11a`, `11d`). */
export function MeetingRow(handle: Handle<MeetingRowProps>) {
  return () => {
    let { detail, href, line, note, phoneLine, status, title } = handle.props
    return (
      <li mix={itemStyle}>
        <a href={href} mix={rowStyle}>
          <span data-meeting-title="" mix={titleStyle}>
            {title}
          </span>
          <span mix={lineStyle}>
            <span mix={wideStyle}>{line}</span>
            <span mix={narrowStyle}>{phoneLine}</span>
            {note == null ? null : <span mix={noteStyle}>{note}</span>}
          </span>
          <StatusTag detail={detail} mix={tagPlace} tone={status.tone}>
            {status.label}
          </StatusTag>
        </a>
      </li>
    )
  }
}
