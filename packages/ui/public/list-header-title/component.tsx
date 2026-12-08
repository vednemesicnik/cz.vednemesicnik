import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-page-title` (kh6gf6k6), which may shrink beside the header's action. */
const titleStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--page-title-font-size)',
  fontWeight: 'var(--page-title-font-weight)',
  letterSpacing: 'var(--page-title-letter-spacing)',
  lineHeight: 'var(--page-title-line-height)',
  margin: 0,
  textWrap: 'pretty',

  '[data-list-header] > &': { minWidth: 0 },
})

/**
 * The page's `<h1>` inside a `ListHeader`. `isFocused` where the page arrives after a step whose
 * subject is gone, so focus lands on the heading rather than nowhere (`12w`).
 */
export function ListHeaderTitle(handle: Handle<{ children?: RemixNode; isFocused?: boolean }>) {
  return () =>
    handle.props.isFocused === true ? (
      <h1 autofocus mix={titleStyle} tabIndex={-1}>
        {handle.props.children}
      </h1>
    ) : (
      <h1 mix={titleStyle}>{handle.props.children}</h1>
    )
}
