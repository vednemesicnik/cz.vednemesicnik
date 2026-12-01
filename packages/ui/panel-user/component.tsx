import type { Handle } from 'remix/component'

import { Avatar } from '../avatar/component.tsx'

export type PanelUserProps = {
  displayName: string
  email: string
}

/** The signed-in person in the panel's foot: initials, the name and the address under it. */
export function PanelUser(handle: Handle<PanelUserProps>) {
  return () => {
    let { displayName, email } = handle.props

    return (
      <div class="vdm-sidebar__user">
        <Avatar name={displayName} size={32} />
        <div class="vdm-sidebar__usertext">
          <span class="vdm-sidebar__username">{displayName}</span>
          <span class="vdm-sidebar__role">{email}</span>
        </div>
      </div>
    )
  }
}
