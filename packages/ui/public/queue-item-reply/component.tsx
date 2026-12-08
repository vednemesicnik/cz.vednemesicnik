import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type QueueItemReplyProps = {
  /** The reply's text, with its line breaks. */
  children?: RemixNode
  /** When it went and who wrote it: _19. 11. v 9:41 · Marie Horáková_. */
  meta: RemixNode
}

/* The design system's `.vdm-queue-item__reply`, with a rule between two of them. */
const replyStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  margin: '10px 0 0',

  '[data-queue-item-reply] + &': {
    borderTop: '1px solid var(--border)',
    paddingTop: '10px',
  },
})

const metaStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

const textStyle = css({
  color: 'var(--text-primary)',
  lineHeight: 1.5,
  margin: 0,
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-line',
})

/** One reply the app sent, in a `QueueItemSent`. */
export function QueueItemReply(handle: Handle<QueueItemReplyProps>) {
  return () => (
    <div data-queue-item-reply="" mix={replyStyle}>
      <span mix={metaStyle}>{handle.props.meta}</span>
      <p mix={textStyle}>{handle.props.children}</p>
    </div>
  )
}
