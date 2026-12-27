import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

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

/* `.mine` of `15c`, on the ground a callout leaves it. */
const textStyle = css({
  background: 'var(--bg-primary)',
  borderRadius: 'var(--radius-md)',
  fontSize: '14px',
  lineHeight: 1.5,
  margin: '8px 0 0',
  overflowWrap: 'anywhere',
  padding: '12px 16px',
  whiteSpace: 'pre-line',
})

/** What a person wrote and the app did not save, open for them to copy (`15c`, `13g`). */
export function UnsavedText(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <details mix={foldStyle} open>
      <summary>Vaše neuložené znění</summary>
      <p mix={textStyle}>{handle.props.children}</p>
    </details>
  )
}
