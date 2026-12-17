import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { IconGlobe } from '../icon-globe/component.tsx'
import { IconUsers } from '../icon-users/component.tsx'

export type AccessGroupIconProps = {
  /** A row for everybody signed in, which no group holds: the globe in place of the users. */
  isEveryone?: boolean
}

/* The design system's `.vdm-access__icon`: the users icon in a 32 px circle, an avatar's size. */
const iconStyle = css({
  alignItems: 'center',
  background: 'var(--bg-tertiary)',
  borderRadius: 'var(--radius-full)',
  color: 'var(--text-secondary)',
  display: 'inline-flex',
  flex: 'none',
  height: '32px',
  justifyContent: 'center',
  width: '32px',
})

/** What stands in an `AccessWho` for a Google group, where an account has its avatar. */
export function AccessGroupIcon(handle: Handle<AccessGroupIconProps>) {
  return () => (
    <span mix={iconStyle}>{handle.props.isEveryone === true ? <IconGlobe /> : <IconUsers />}</span>
  )
}
