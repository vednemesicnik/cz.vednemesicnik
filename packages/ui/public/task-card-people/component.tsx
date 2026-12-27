import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-taskcard__people`. */
const peopleStyle = css({
  alignItems: 'center',
  color: 'var(--text-secondary)',
  display: 'flex',
  fontSize: '12px',
  gap: '6px',
  lineHeight: 1.4,
  minWidth: 0,
})

/** Who has the task of a `TaskCard`: an `AvatarStack` and the same people in words beside it. */
export function TaskCardPeople(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={peopleStyle}>{handle.props.children}</div>
}
