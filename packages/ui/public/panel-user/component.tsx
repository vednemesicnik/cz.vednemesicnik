import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { Avatar } from '../avatar/component.tsx'

export type PanelUserProps = {
  displayName: string
  email: string
}

/* The design system's `.vdm-sidebar__user`, `__usertext`, `__username` and `__role`
   (`ds/components/bundle.css`, 6oq3nr06). A name or an address of any length stays inside the panel:
   the name wraps, a word without a space anywhere, in at most two lines; the address keeps one
   line and ends in an ellipsis. Both stay whole in the text for a screen reader and copying. */
const userStyle = css({ alignItems: 'center', display: 'flex', gap: '10px' })

const userTextStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1px',
  minWidth: 0,
})

const nameStyle = css({
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 2,
  display: '-webkit-box',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-medium)',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
})

const addressStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '11px',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
})

/** The signed-in person in the panel's foot: initials, the name and the address under it. */
export function PanelUser(handle: Handle<PanelUserProps>) {
  return () => {
    let { displayName, email } = handle.props

    return (
      <div mix={userStyle}>
        <Avatar name={displayName} size={32} />
        <div mix={userTextStyle}>
          <span mix={nameStyle}>{displayName}</span>
          <span mix={addressStyle}>{email}</span>
        </div>
      </div>
    )
  }
}
