import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type CalloutReturnedProps = {
  /** The text as it was written; its line breaks stay. */
  children?: RemixNode
  /** Names the text, and folds it once it is copied: _Váš neuložený výsledek_. */
  label: string
}

const foldStyle = css({
  marginTop: '8px',

  '& > summary': {
    color: 'var(--text-primary)',
    cursor: 'pointer',
    fontWeight: 'var(--font-weight-medium)',
    width: 'fit-content',
  },
  '& > summary:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/* The design system's `.vdm-callout__returned`. */
const textStyle = css({
  background: 'var(--bg-primary)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: '8px 0 0',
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
      <details data-callout-returned="" mix={foldStyle} open>
        <summary>{label}</summary>
        <p mix={textStyle}>{children}</p>
      </details>
    )
  }
}
