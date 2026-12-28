import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { Disclosure, type DisclosureProps } from '../disclosure/component.tsx'

export type QueueItemQuotedProps = Omit<
  DisclosureProps,
  'children' | 'isOpen' | 'summary' | 'variant'
> & {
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

/* The design system's `.vdm-queue-item__quoted-text`. */
const textStyle = css({ margin: 0, paddingBlock: '2px 6px', whiteSpace: 'pre-line' })

/**
 * An e-mail quoted inside a message, in a `QueueItemQuote` that `hasParts`: closed under one line,
 * in a `Disclosure`, which its other attributes reach as they are.
 */
export function QueueItemQuoted(handle: Handle<QueueItemQuotedProps>) {
  return () => {
    let { children, mix, summary, ...attributes } = handle.props
    return (
      <Disclosure
        {...attributes}
        data-queue-item-quoted=""
        mix={[quotedStyle, mix]}
        summary={summary}
        variant="quiet"
      >
        <blockquote mix={textStyle}>{children}</blockquote>
      </Disclosure>
    )
  }
}
