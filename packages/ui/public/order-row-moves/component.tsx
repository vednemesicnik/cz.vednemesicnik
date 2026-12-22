import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-order__moves`; what a row's tint and a finger ask of the buttons is in
   `button-style.ts`. */
const movesStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '8px',
  '@media (pointer: coarse)': { gap: '14px' },
})

/** The end of an `OrderRow` being ordered: its `OrderForm`, _Výš_ and _Níž_. */
export function OrderRowMoves(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span data-order-row-moves="" mix={movesStyle}>
      {handle.props.children}
    </span>
  )
}
