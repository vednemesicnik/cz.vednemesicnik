import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type QueueItemMoreProps = Omit<Props<'a'>, 'children' | 'class' | 'href' | 'role'> & {
  children?: RemixNode
  /** The card with its whole message. */
  href: string
}

/* The design system's `.vdm-queue-item__more`: tucked 8 px closer to the quote it opens. */
const moreStyle = css({
  alignSelf: 'flex-start',
  color: 'var(--link-strong)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-medium)',
  marginTop: '-8px',
  textDecoration: 'underline',
  textUnderlineOffset: '2px',

  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/**
 * The way to the rest of a clamped `QueueItemQuote`, right under it. Its other attributes reach
 * the `<a>` as they are.
 */
export function QueueItemMore(handle: Handle<QueueItemMoreProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <a {...attributes} mix={[moreStyle, mix]}>
        {children}
      </a>
    )
  }
}
