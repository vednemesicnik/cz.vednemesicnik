import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type QueueItemReplyProps = Omit<Props<'div'>, 'children' | 'class'> & {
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

/** One reply the app sent, in a `QueueItemSent`. Its other attributes reach the `<div>` as they are. */
export function QueueItemReply(handle: Handle<QueueItemReplyProps>) {
  return () => {
    let { children, meta, mix, ...attributes } = handle.props
    return (
      <div {...attributes} data-queue-item-reply="" mix={[replyStyle, mix]}>
        <span mix={metaStyle}>{meta}</span>
        <p mix={textStyle}>{children}</p>
      </div>
    )
  }
}
