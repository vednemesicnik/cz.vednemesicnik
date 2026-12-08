import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type SoloCardTextProps = Omit<Props<'p'>, 'class'>

/* The design system's `.vdm-signin__text`. */
const textStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.55,
  margin: 0,
  textAlign: 'center',
  textWrap: 'pretty',
})

/**
 * A sentence of a `SoloCard` under its title: what happened, what comes next. Its attributes
 * reach the `<p>` as they are, a `mix` included.
 */
export function SoloCardText(handle: Handle<SoloCardTextProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} data-solo-card-text="" mix={[textStyle, mix]} />
  }
}
