import type { Handle } from 'remix/component'

/** The line between groups of the panel's sections. */
export function PanelSeparator(_handle: Handle) {
  return () => <span class="vdm-sidebar__sep" role="separator"></span>
}
