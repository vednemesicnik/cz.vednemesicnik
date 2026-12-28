import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { Disclosure } from '../disclosure/component.tsx'

export type CalloutReturnedProps = {
  /** The text as it was written; its line breaks stay. */
  children?: RemixNode
  /** Names the text, and folds it once it is copied: _Váš neuložený výsledek_. */
  label: string
}

/* The design system's `.vdm-callout__returned`. */
const textStyle = css({
  background: 'var(--bg-primary)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
  overflowWrap: 'anywhere',
  padding: '12px 16px',
  whiteSpace: 'pre-line',
})

/**
 * What a person wrote and could not be saved, given back whole in the `Callout` that says so, open
 * for them to select and copy.
 */
export function CalloutReturned(handle: Handle<CalloutReturnedProps>) {
  return () => {
    let { children, label } = handle.props
    return (
      <Disclosure data-callout-returned="" isOpen summary={label} variant="quiet">
        <p mix={textStyle}>{children}</p>
      </Disclosure>
    )
  }
}
