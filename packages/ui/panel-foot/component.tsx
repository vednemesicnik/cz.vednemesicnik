import type { Handle, RemixNode } from 'remix/component'

export type PanelFootProps = { children?: RemixNode }

/** The panel's foot: `PanelUser`, `PanelSignOut`, and whatever an app adds under them. */
export function PanelFoot(handle: Handle<PanelFootProps>) {
  return () => <div class="vdm-sidebar__foot">{handle.props.children}</div>
}
