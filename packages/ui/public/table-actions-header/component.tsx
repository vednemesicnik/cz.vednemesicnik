import type { Handle } from 'remix/component'

/**
 * The head cell over a table's actions: named _Akce_ for a screen reader, empty on the screen.
 * `Table` keeps the hidden name inside the table that scrolls sideways.
 */
export function TableActionsHeader(_handle: Handle) {
  return () => (
    <span role="columnheader">
      <span class="vdm-sr-only">Akce</span>
    </span>
  )
}
