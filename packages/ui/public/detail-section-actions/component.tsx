import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-detail-section__actions`: never wider than the section. */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flex: 'none',
  flexWrap: 'wrap',
  gap: '8px',
  maxWidth: '100%',
})

/** What stands beside a section's title in its `DetailSectionHead`: a button, a `StateFilter`. */
export function DetailSectionActions(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={actionsStyle}>{handle.props.children}</div>
}
