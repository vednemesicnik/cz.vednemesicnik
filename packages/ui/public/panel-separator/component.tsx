import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-sidebar__sep` (`ds/components/bundle.css`). */
const separatorStyle = css({
  backgroundColor: 'var(--border)',
  height: '1px',
  margin: '8px 10px',
})

/** The line between groups of the panel's sections. */
export function PanelSeparator(_handle: Handle) {
  return () => <span mix={separatorStyle} role="separator"></span>
}
