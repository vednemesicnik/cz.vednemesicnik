import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type PanelNavProps = { children?: RemixNode }

/* The design system's `.vdm-sidebar__nav` (`ds/components/bundle.css`). */
const navStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-sm)',
  gap: '2px',
})

/** The app's sections in the panel: `PanelItem`s, `PanelSeparator` between groups. */
export function PanelNav(handle: Handle<PanelNavProps>) {
  return () => (
    <nav aria-label="Sekce aplikace" mix={navStyle}>
      {handle.props.children}
    </nav>
  )
}
