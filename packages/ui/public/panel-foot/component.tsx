import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type PanelFootProps = { children?: RemixNode }

/* The design system's `.vdm-sidebar__foot` (`ds/components/bundle.css`): pushed to the panel's end. */
const footStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  marginTop: 'auto',
  padding: '0 8px',
})

/** The panel's foot: `PanelUser`, any `PanelLink` rows, `PanelSignOut`, and whatever an app adds under them. */
export function PanelFoot(handle: Handle<PanelFootProps>) {
  return () => <div mix={footStyle}>{handle.props.children}</div>
}
