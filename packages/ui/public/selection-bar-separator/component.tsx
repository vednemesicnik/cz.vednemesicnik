import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-selectionbar__sep`. */
const separatorStyle = css({
  backgroundColor: 'var(--border-accent)',
  height: '20px',
  margin: '0 4px',
  width: '1px',
})

/** The line of a `SelectionBar` between what is picked and what can be done with it. */
export function SelectionBarSeparator(_handle: Handle) {
  return () => <span aria-hidden="true" mix={separatorStyle} />
}
