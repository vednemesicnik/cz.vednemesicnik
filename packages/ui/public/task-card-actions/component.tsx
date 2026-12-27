import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-taskcard__actions`. */
const actionsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '6px' })

/**
 * What can be done with the task of a `TaskCard` right on its board: small outline buttons, links or
 * forms, last on the card. Each of them goes on with the task's title for a screen reader, since a
 * board repeats the same one from card to card.
 */
export function TaskCardActions(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div data-task-card-actions="" mix={actionsStyle}>
      {handle.props.children}
    </div>
  )
}
