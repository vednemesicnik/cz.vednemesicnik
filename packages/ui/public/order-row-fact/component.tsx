import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-order__fact`: short lines one under another, side by side under the
   text where the list is narrow. */
const factStyle = css({
  alignItems: 'flex-start',
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: '13px',
  fontVariantNumeric: 'tabular-nums',
  gap: '2px',
  minWidth: 0,

  '& > a': { paddingBlock: '2px' },
  '@container order-list (width < 480px)': {
    flexFlow: 'row wrap',
    gap: '2px 16px',
    gridColumn: 1,
    gridRow: 2,
  },
})

/** What the page knows of an `OrderRow`'s item, such as how many people have a role. */
export function OrderRowFact(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span data-order-row-fact="" mix={factStyle}>
      {handle.props.children}
    </span>
  )
}
