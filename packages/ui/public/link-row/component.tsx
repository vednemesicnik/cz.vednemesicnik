import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type LinkRowProps = {
  /** The row's `LinkRowText`, then its `LinkRowActions`. */
  children?: RemixNode
  /**
   * The row's id, which a page's address can point to, so a form sent from it comes back there. It
   * keys the row too: the runtime, updating a page in place, pairs rows by it, so a row that moves
   * keeps the button that has focus.
   */
  id?: string
}

/*
 * The canvas's `.lrow2` (Portál's `15a`, `15d`): the label and its lines, the buttons at the
 * end, top-aligned so a long label wraps beside them. Narrower than 480 px of its `ListBox`, the
 * buttons go under the label, where an 80-character label would otherwise have 170 px.
 */
const rowStyle = css({
  alignItems: 'start',
  borderBottom: '1px solid var(--border)',
  display: 'grid',
  gap: '8px 16px',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  padding: '12px 16px',
  '&:last-child': { borderBottom: 0 },
  '@container (width < 480px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
})

/** One link of a list that is kept: its `LinkRowText` and its `LinkRowActions`. */
export function LinkRow(handle: Handle<LinkRowProps>) {
  return () => {
    let { children, id } = handle.props
    return (
      <div data-link-row="" data-rmx-key={id} id={id} mix={rowStyle}>
        {children}
      </div>
    )
  }
}
