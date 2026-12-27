import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class, since the look is its own. */
export type DetailRowTextProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-detail-row__text`. */
const textStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.45,
  textWrap: 'pretty',
})

/** A sentence about the value, on a line of its own under it in a `DetailRowValue`. */
export function DetailRowText(handle: Handle<DetailRowTextProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[textStyle, mix]} />
  }
}
