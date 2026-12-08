import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the foot's own. */
export type BlockFootProps = Omit<Props<'div'>, 'class'>

/*
 * The design system's `.vdm-foot`: the line is the foot's own top edge, 12 px above its words.
 * The design system's 14 px above the line is the caller's `mix`.
 */
const footStyle = css({
  borderTop: '1px solid var(--border)',
  color: 'var(--text-tertiary)',
  fontSize: 'var(--font-size-xs)',
  paddingTop: '12px',
})

/** A quiet sentence under a block, a list or a history, after a hairline. */
export function BlockFoot(handle: Handle<BlockFootProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-block-foot="" mix={[footStyle, mix]} />
  }
}
