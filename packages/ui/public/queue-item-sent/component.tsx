import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'

export type QueueItemSentProps = Omit<Props<'details'>, 'children' | 'class' | 'open'> & {
  /** What it holds, one `QueueItemReply` each, newest first. */
  children?: RemixNode
  isOpen?: boolean
  /** The line it opens by: _Dřívější odpovědi z Publikace (1)_. */
  summary: RemixNode
}

/* The design system's `.vdm-queue-item__sent`. */
const sentStyle = css({
  borderTop: '1px solid var(--border)',
  fontSize: 'var(--font-size-sm)',
  paddingTop: '12px',
})

/* Its `> summary`, a taller target on a phone. */
const summaryStyle = css({
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  fontWeight: 'var(--font-weight-medium)',
  paddingBlock: '6px',
  width: 'fit-content',

  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  [PHONE]: { paddingBlock: '12px' },
})

/**
 * What the app already sent about a `QueueItem`'s message, closed under a line of its own. The
 * line is a prop, since it has to be the `<details>`' first child. Its other attributes reach the
 * `<details>` as they are.
 */
export function QueueItemSent(handle: Handle<QueueItemSentProps>) {
  return () => {
    let { children, isOpen, mix, summary, ...attributes } = handle.props
    return (
      <details
        {...attributes}
        data-queue-item-sent=""
        mix={[sentStyle, mix]}
        open={isOpen === true ? true : undefined}
      >
        <summary mix={summaryStyle}>{summary}</summary>
        {children}
      </details>
    )
  }
}
