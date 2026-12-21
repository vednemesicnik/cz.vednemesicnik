import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type SoloCardColumnProps = { children?: RemixNode }

const columnStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  maxWidth: '400px',
  width: '100%',
})

/**
 * A `SoloCard` with a `SoloCardNote` under it, outside its frame: a sentence for a reader the card
 * itself is not for. Stands in a `CardPage`.
 */
export function SoloCardColumn(handle: Handle<SoloCardColumnProps>) {
  return () => <div mix={columnStyle}>{handle.props.children}</div>
}
