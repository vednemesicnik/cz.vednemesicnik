import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type SendLinkRowProps = {
  children?: RemixNode
}

/* The design system's `.vdm-sendlink__row`. */
const rowStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
})

/**
 * The row of a link that is sent on (`17b`): a `CopyButton` and a `ShareButton`. The address, both
 * buttons and the sentence for a refused clipboard are each an item of this one row, so the buttons
 * stand beside each other under a long address and the sentence comes last.
 */
export function SendLinkRow(handle: Handle<SendLinkRowProps>) {
  return () => (
    <div data-send-link-row="" mix={rowStyle}>
      {handle.props.children}
    </div>
  )
}
