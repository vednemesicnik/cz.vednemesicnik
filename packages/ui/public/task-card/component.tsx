import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-taskcard`. */
const cardStyle = css({
  background: 'var(--card-bg)',
  border: '1px solid var(--card-border)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-xs)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '8px',
  lineHeight: 1.4,
  minWidth: 0,
  overflowWrap: 'anywhere',
  padding: '10px 12px',
  position: 'relative',
})

/**
 * The design system's task card: what a `Board` says of one task at a glance. `TaskCardTitle`
 * opens the task, `TaskCardMeta` holds its facts in a line, `TaskCardPeople` who has it and
 * `TaskCardActions` what can be done with it.
 */
export function TaskCard(handle: Handle<{ children?: RemixNode }>) {
  return () => <article mix={cardStyle}>{handle.props.children}</article>
}
