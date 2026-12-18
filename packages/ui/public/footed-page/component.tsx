import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PageFoot } from '../page-foot/component.tsx'

export type FootedPageProps = {
  /** `BrandHead` and the page's `<main>`. */
  children?: RemixNode
  /** The manual's chapter for the page's reader, such as `${MANUAL_PATH}#zadatele`. */
  manualHref: string
}

/* A column at least the window's height, whose last child is the foot: on a short page it stands
   on the window's bottom edge (`30b`). */
const pageStyle = css({
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100dvh',
})

/**
 * A page under `BrandHead` that ends with `PageFoot` (`30b`): an app's frame wraps itself in it
 * where the page's reader has a chapter in the manual, such as Účty's request form.
 */
export function FootedPage(handle: Handle<FootedPageProps>) {
  return () => (
    <div mix={pageStyle}>
      {handle.props.children}
      <PageFoot href={handle.props.manualHref} />
    </div>
  )
}
