import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type ImageTileFailTextProps = Omit<Props<'p'>, 'class'>

const failTextStyle = css({
  color: 'var(--error-text)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 'var(--font-weight-medium)',
  lineHeight: 1.5,
})

/**
 * The design system's sentence on an image tile whose file failed or could not be read, in the
 * error's colour. Its margin is the caller's.
 */
export function ImageTileFailText(handle: Handle<ImageTileFailTextProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} mix={[failTextStyle, mix]} />
  }
}
