import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type QueueItemOwnProps = Omit<Props<'p'>, 'children' | 'class'> & {
  /** The sender's words, with their line breaks. */
  children?: RemixNode
}

/* The design system's `.vdm-queue-item__own`. */
const ownStyle = css({ margin: 0, whiteSpace: 'pre-line' })

/**
 * What the sender wrote above or below a `QueueItemQuoted`, in a `QueueItemQuote` that `hasParts`:
 * always whole. Its other attributes reach the `<p>` as they are.
 */
export function QueueItemOwn(handle: Handle<QueueItemOwnProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <p {...attributes} data-queue-item-own="" mix={[ownStyle, mix]}>
        {children}
      </p>
    )
  }
}
