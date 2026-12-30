import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-phonerow__about`. */
const aboutStyle = css({
  alignSelf: 'flex-start',
  color: 'var(--text-secondary)',
  display: 'flex',
  flex: '1 1 140px',
  flexDirection: 'column',
  fontSize: '13px',
  gap: '4px',
  lineHeight: 1.45,
  minWidth: 0,
  overflowWrap: 'anywhere',
})

/**
 * Why to look at the row, then a line of facts, each a `<span>` or a `StatusTag` of its own: the
 * state with its detail or a `PhoneRowLate`, and under it an address or a day, whose label and
 * value a `PhoneRowFact` keeps together.
 */
export function PhoneRowAbout(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div data-phone-row-about="" mix={aboutStyle}>
      {handle.props.children}
    </div>
  )
}
