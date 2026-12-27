import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { Avatar } from '../avatar/component.tsx'

export type AvatarStackProps = {
  /** Everybody's names in the order they stand in; from the fourth on they are only counted. */
  names: readonly string[]
}

/** How many faces the stack draws before it counts the rest. */
const MOST_FACES = 3

/* The design system's `.vdm-avatars`; the overlap and the ring are in `Avatar`'s style. */
const stackStyle = css({ alignItems: 'center', display: 'inline-flex', flex: 'none' })

/* `__more`, as tall as a face. */
const moreStyle = css({
  alignItems: 'center',
  background: 'var(--bg-tertiary)',
  borderRadius: 'var(--radius-full)',
  boxShadow: '0 0 0 2px var(--card-bg)',
  boxSizing: 'border-box',
  color: 'var(--text-secondary)',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: '11px',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 'var(--font-weight-semibold)',
  height: '24px',
  justifyContent: 'center',
  marginLeft: '-6px',
  minWidth: '24px',
  padding: '0 5px',
})

/**
 * The design system's avatar stack: the faces of the people on a record, at most three, and how
 * many more there are. Decoration, so a screen reader skips it: the names stand in words beside it.
 */
export function AvatarStack(handle: Handle<AvatarStackProps>) {
  return () => {
    let { names } = handle.props
    let more = names.length - MOST_FACES
    return (
      <span aria-hidden="true" data-avatar-stack="" mix={stackStyle}>
        {names.slice(0, MOST_FACES).map((name, index) => (
          <Avatar key={index} name={name} size={24} />
        ))}
        {more > 0 ? <span mix={moreStyle}>+{more}</span> : null}
      </span>
    )
  }
}
