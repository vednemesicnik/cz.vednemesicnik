import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/**
 * The person's initial in a circle, never their Google photo — it does not change
 * under us and says the same thing.
 *
 * `aria-hidden`, because the name it abbreviates is always beside it: in the panel's
 * account row and again inside the sign-out dialog. Read out, it would say the person's
 * initials and then their name.
 */
const avatarStyle = css({
  background: 'var(--color-accent-200)',
  borderRadius: '50%',
  color: 'var(--color-accent-800)',
  display: 'grid',
  flex: 'none',
  /* Family, size and weight separately: a `font:` shorthand cannot carry a `calc()`
     size, and every step of the ladder is one. */
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 600,
  height: '26px',
  lineHeight: 'var(--line-height-2xs)',
  placeItems: 'center',
  width: '26px',
})

export type AvatarProps = {
  /** The full name, abbreviated here rather than by the caller. */
  name: string
}

/** "Marek Vzorový" → "MH"; a single name gives a single letter. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part !== '')
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
}

export function Avatar(handle: Handle<AvatarProps>) {
  return () => {
    let { name } = handle.props

    return (
      <span aria-hidden="true" mix={avatarStyle}>
        {initials(name)}
      </span>
    )
  }
}
