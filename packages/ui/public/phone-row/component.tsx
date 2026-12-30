import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type PhoneRowProps = {
  children?: RemixNode
  /** Out of play, as `TableRow`'s: a cancelled invoice, its value struck too. */
  isMuted?: boolean
}

/* The design system's `.vdm-phonerow`, the box its title's link is stretched over. */
const rowStyle = css({
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  padding: '14px 0',
  position: 'relative',
})

/**
 * One row of a `PhoneList`: a `PhoneRowHead` with who and how much, then a `PhoneRowFoot` with what
 * more there is to say on the left and the row's actions on the right.
 */
export function PhoneRow(handle: Handle<PhoneRowProps>) {
  return () => {
    let { children, isMuted = false } = handle.props
    return (
      <li data-muted={isMuted ? '' : undefined} data-phone-row="" mix={rowStyle}>
        {children}
      </li>
    )
  }
}
