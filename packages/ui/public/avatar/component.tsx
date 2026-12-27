import type { Handle } from 'remix/component'
import { css } from 'remix/component'

export type AvatarProps = {
  /** The name the initials come from: the name from Google, or the address before it. */
  name: string
  /** Width and height in pixels. */
  size: number
}

/** Up to two initials, from the first letters of the first two words. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part !== '')
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

/* The design system's `.vdm-avatar` (`ds/components/bundle.css`), and in an `AvatarStack` the ring
   and the overlap of `.vdm-avatars`. */
const avatarStyle = css({
  alignItems: 'center',
  background: 'var(--gradient-signature)',
  borderRadius: 'var(--radius-full)',
  color: 'var(--color-white)',
  display: 'inline-flex',
  flex: 'none',
  fontFamily: 'var(--font-family)',
  fontWeight: 'var(--font-weight-semibold)',
  justifyContent: 'center',
  overflow: 'hidden',

  '[data-avatar-stack] > &': { boxShadow: '0 0 0 2px var(--card-bg)' },
  '[data-avatar-stack] > * + &': { marginLeft: '-6px' },
})

/**
 * The design system's `Avatar` without a picture: initials on the brand gradient. Decoration,
 * because the name always stands beside it.
 */
export function Avatar(handle: Handle<AvatarProps>) {
  return () => {
    let { name, size } = handle.props

    /* The size is the caller's number, so it stays on the element. */
    return (
      <span
        aria-hidden="true"
        mix={avatarStyle}
        style={{
          fontSize: `${size * 0.4}px`,
          height: `${size}px`,
          width: `${size}px`,
        }}
      >
        {initials(name)}
      </span>
    )
  }
}
