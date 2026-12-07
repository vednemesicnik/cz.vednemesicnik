import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PAGE_CHANGE_CALLOUT_ATTRIBUTE } from '../page-change.ts'
import { PageChangeFailureCallout } from '../page-change-failure-callout/component.tsx'

export type DialogBodyProps = {
  /** The dialog's Callout, its paragraphs and its fields. */
  children?: RemixNode
}

/* A failed page change replaces a Callout the dialog drew from an earlier attempt (`32c`), on its
   own or in an alert region of its own. `important`, because the Callout's own `display` sits in
   a layer of its own, which would rank against this one by which the page inserted first. */
const bodyStyle = css({
  [`&:has([${PAGE_CHANGE_CALLOUT_ATTRIBUTE}="shown"]) > :not([${PAGE_CHANGE_CALLOUT_ATTRIBUTE}]):is([data-callout], :has(> [data-callout]))`]:
    { display: 'none !important' },
})

/**
 * The body of a `Dialog`, between its `DialogTitle` and its actions. It starts with the place for
 * the failure of a page change while the dialog stands (`PageChangeFailureCallout`, `32c`), above
 * the dialog's own Callout, where the dialog's errors stand (`11c`).
 */
export function DialogBody(handle: Handle<DialogBodyProps>) {
  return () => (
    <div class="vdm-dialog__body" mix={bodyStyle}>
      <PageChangeFailureCallout />
      {handle.props.children}
    </div>
  )
}
