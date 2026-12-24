import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'

export type QueueItemQuotedProps = Omit<Props<'details'>, 'children' | 'class' | 'open'> & {
  /** The quoted e-mail, without the marks a mail client puts before its lines. */
  children?: RemixNode
  /** The line that stands for it and opens it. */
  summary: RemixNode
}

/* The design system's `.vdm-queue-item__quoted`: its rule runs along the whole open quote, so that
   the middle of a long one still reads as somebody else's words. */
const quotedStyle = css({
  borderInlineStart: '2px solid var(--border-strong)',
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  paddingInlineStart: '12px',
})

/* Its `> summary`, a taller target on a phone. */
const summaryStyle = css({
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

/* The design system's `.vdm-queue-item__quoted-text`. */
const textStyle = css({ margin: 0, paddingBlock: '2px 6px', whiteSpace: 'pre-line' })

/**
 * An e-mail quoted inside a message, in a `QueueItemQuote` that `hasParts`: closed under one line.
 * The line is a prop, since it has to be the `<details>`' first child. Its other attributes reach
 * the `<details>` as they are.
 */
export function QueueItemQuoted(handle: Handle<QueueItemQuotedProps>) {
  return () => {
    let { children, mix, summary, ...attributes } = handle.props
    return (
      <details {...attributes} data-queue-item-quoted="" mix={[quotedStyle, mix]}>
        <summary mix={summaryStyle}>{summary}</summary>
        <blockquote mix={textStyle}>{children}</blockquote>
      </details>
    )
  }
}
