import type { Handle, RemixNode } from 'remix/component'

export type PanelNavProps = { children?: RemixNode }

/** The app's sections in the panel: `PanelItem`s, `PanelSeparator` between groups. */
export function PanelNav(handle: Handle<PanelNavProps>) {
  return () => (
    <nav aria-label="Sekce aplikace" class="vdm-sidebar__nav">
      {handle.props.children}
    </nav>
  )
}
