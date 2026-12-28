import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { Disclosure, type DisclosureProps } from '../disclosure/component.tsx'

export type QueueItemSentProps = Omit<DisclosureProps, 'children' | 'summary' | 'variant'> & {
  /** What it holds, one `QueueItemReply` each, newest first. */
  children?: RemixNode
  /** The line it opens by: _Dřívější odpovědi z Publikace (1)_. */
  summary: RemixNode
}

/* The design system's `.vdm-queue-item__sent`. */
const sentStyle = css({
  borderTop: '1px solid var(--border)',
  fontSize: 'var(--font-size-sm)',
  paddingTop: '12px',
})

/**
 * What the app already sent about a `QueueItem`'s message, closed under a line of its own, in a
 * `Disclosure`, which its other attributes reach as they are.
 */
export function QueueItemSent(handle: Handle<QueueItemSentProps>) {
  return () => {
    let { children, mix, summary, ...attributes } = handle.props
    return (
      <Disclosure
        {...attributes}
        data-queue-item-sent=""
        mix={[sentStyle, mix]}
        summary={summary}
        variant="quiet"
      >
        {/* One block, since the replies carry the rule and the space between them. */}
        <div>{children}</div>
      </Disclosure>
    )
  }
}
