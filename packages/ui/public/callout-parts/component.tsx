import type { Handle } from 'remix/component'

import { Link } from '../link/component.tsx'
import { NewTabMark } from '../new-tab-mark/component.tsx'

/** A sentence of a Callout: plain text, and links to Drive that open in a new tab. */
export type CalloutPart = string | { href: string; text: string }

export function CalloutParts(handle: Handle<{ parts: readonly CalloutPart[] }>) {
  return () => (
    <>
      {handle.props.parts.map((part) =>
        typeof part === 'string' ? (
          part
        ) : (
          <Link href={part.href} rel="noopener" target="_blank">
            {part.text}
            <NewTabMark />
          </Link>
        ),
      )}
    </>
  )
}
