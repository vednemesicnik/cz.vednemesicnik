import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { linkDescriptionStyle, linkDestinationStyle, linkLabelStyle } from '../link-text-style.ts'

export type LinkListItemProps = {
  /** The label. */
  children?: RemixNode
  description?: string | null
  /** Where the link leads, such as a host, said under the label. */
  destination: string
  href: string
}

/* The canvas's `.lk > li`: the label over its lines, padded, a hairline under every item but the
   last. */
const itemStyle = css({
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,
  padding: '10px 16px',
  '&:last-child': { borderBottom: 0 },
})

/**
 * One link of a `LinkList`: its label as the link, an optional description, and where it leads.
 * It opens in the same window, as a signpost's links do (Portál's `11a`).
 */
export function LinkListItem(handle: Handle<LinkListItemProps>) {
  return () => {
    let { children, description, destination, href } = handle.props
    return (
      <li mix={itemStyle}>
        <a href={href} mix={linkLabelStyle}>
          {children}
        </a>
        {description === undefined || description === null ? null : (
          <span mix={linkDescriptionStyle}>{description}</span>
        )}
        <span mix={linkDestinationStyle}>{destination}</span>
      </li>
    )
  }
}
