import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-taskcard__num`. */
const numberStyle = css({ color: 'var(--text-tertiary)', fontVariantNumeric: 'tabular-nums' })

/** The number people name a task by, first in a `TaskCardMeta`: _#16_. */
export function TaskCardNumber(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={numberStyle}>{handle.props.children}</span>
}
