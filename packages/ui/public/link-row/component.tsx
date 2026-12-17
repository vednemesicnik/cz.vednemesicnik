import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import {
  linkDescriptionStyle,
  linkDestinationStyle,
  linkLabelStyle,
  linkTextStyle,
} from '../link-text-style.ts'

export type LinkRowProps = {
  /** The row's buttons, at its end: _Upravit_ and _Odebrat_, or the order's. */
  actions?: RemixNode
  description?: string | null
  /** Where the link leads, under the label; left out while the row is being ordered. */
  destination?: string
  href: string
  /**
   * The row's id, which a page's address can point to, so a form sent from it comes back there. It
   * keys the row too: the runtime, updating a page in place, pairs rows by it, so a row that moves
   * keeps the button that has focus.
   */
  id?: string
  label: string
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

/* The canvas's `.rowacts`: the buttons in a row of their own, which `button-style.ts` gives a
   44 px tap area on a touch screen. */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '4px',
  justifyContent: 'flex-end',
  '@container (width < 480px)': { justifyContent: 'flex-start' },
})

/** One link of a list that is kept: its label, its lines and its buttons. */
export function LinkRow(handle: Handle<LinkRowProps>) {
  return () => {
    let { actions, description, destination, href, id, label } = handle.props
    return (
      <div data-link-row="" data-rmx-key={id} id={id} mix={rowStyle}>
        <span mix={linkTextStyle}>
          <a href={href} mix={linkLabelStyle}>
            {label}
          </a>
          {description === undefined || description === null ? null : (
            <span mix={linkDescriptionStyle}>{description}</span>
          )}
          {destination === undefined ? null : <span mix={linkDestinationStyle}>{destination}</span>}
        </span>
        {actions === undefined ? null : (
          <span data-link-row-actions="" mix={actionsStyle}>
            {actions}
          </span>
        )}
      </div>
    )
  }
}
