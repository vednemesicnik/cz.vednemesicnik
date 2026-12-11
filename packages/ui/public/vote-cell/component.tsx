import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { IconCalendar } from '../icon-calendar/component.tsx'

/**
 * What a cell says: an answer (`yes`, `maybe`, `no`), what the person's calendar says before they
 * answered (`free`, `busy`, an estimate never counted), or `unknown` when nothing is known.
 */
export type VoteCellTone = 'busy' | 'free' | 'maybe' | 'no' | 'unknown' | 'yes'

export type VoteCellProps = Omit<Props<'span'>, 'children' | 'class'> & {
  /** The app's word for it, never shortened: _Můžu_, _Když to bude nutné_, _volno_, _bez hlasu_. */
  children?: RemixNode
  tone: VoteCellTone
}

/*
 * The design system's `.vdm-votecell`: one answer in the overview of people × options, filling its
 * cell and stretching to its row's height, a long word wrapping in balanced lines. An estimate
 * stands on the page's fill with the calendar icon, so it never reads as an answer.
 */
const cellStyle = css({
  alignItems: 'center',
  alignSelf: 'stretch',
  border: '1px solid transparent',
  borderRadius: 'var(--radius-md)',
  boxSizing: 'border-box',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-medium)',
  gap: '5px',
  justifyContent: 'center',
  lineHeight: 1.2,
  minHeight: '32px',
  padding: '4px 8px',
  textAlign: 'center',
  textWrap: 'balance',
  width: '100%',

  '&[data-tone="yes"]': {
    backgroundColor: 'var(--badge-emerald-bg)',
    borderColor: 'var(--state-published-border)',
    color: 'var(--badge-emerald-text)',
  },
  '&[data-tone="maybe"]': {
    backgroundColor: 'var(--badge-amber-bg)',
    borderColor: 'var(--state-pending-border)',
    color: 'var(--badge-amber-text)',
  },
  '&[data-tone="no"]': {
    backgroundColor: 'var(--bg-tertiary)',
    borderColor: 'var(--border)',
    color: 'var(--text-secondary)',
  },
  '&[data-tone="free"]': {
    backgroundColor: 'var(--bg-primary)',
    borderColor: 'var(--border-hover)',
    color: 'var(--badge-emerald-text)',
  },
  '&[data-tone="busy"]': {
    backgroundColor: 'var(--bg-primary)',
    borderColor: 'var(--border-hover)',
    color: 'var(--text-secondary)',
  },
  '&[data-tone="unknown"]': {
    backgroundColor: 'transparent',
    borderColor: 'var(--border)',
    color: 'var(--text-tertiary)',
  },
})

/* `.vdm-votecell__icon`. */
const iconStyle = css({ flex: 'none' })

/**
 * One answer in an overview of who answered what (Schůzky's votes): an answer in its colour, the
 * calendar's estimate with its icon, or nothing known. Its attributes reach the `<span>`.
 */
export function VoteCell(handle: Handle<VoteCellProps>) {
  return () => {
    let { children, mix, tone, ...attributes } = handle.props
    let isEstimate = tone === 'free' || tone === 'busy'
    return (
      <span {...attributes} data-tone={tone} data-vote-cell="" mix={[cellStyle, mix]}>
        {isEstimate ? <IconCalendar mix={iconStyle} size={12} /> : null}
        {children}
      </span>
    )
  }
}
