import type { Handle, RemixNode } from 'remix/component'

import {
  linkDescriptionStyle,
  linkDestinationStyle,
  linkLabelStyle,
  linkTextStyle,
} from '../link-text-style.ts'

export type LinkRowTextProps = {
  /** The label. */
  children?: RemixNode
  description?: string | null
  /** Where the link leads, under the label; left out while the row is being ordered. */
  destination?: string
  href: string
}

/** A `LinkRow`'s link: its label as the link, an optional description and where it leads. */
export function LinkRowText(handle: Handle<LinkRowTextProps>) {
  return () => {
    let { children, description, destination, href } = handle.props
    return (
      <span mix={linkTextStyle}>
        <a href={href} mix={linkLabelStyle}>
          {children}
        </a>
        {description === undefined || description === null ? null : (
          <span mix={linkDescriptionStyle}>{description}</span>
        )}
        {destination === undefined ? null : <span mix={linkDestinationStyle}>{destination}</span>}
      </span>
    )
  }
}
