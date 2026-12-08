import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class, since the look is the label's own. */
export type DetailRowLabelProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-detail-row__label`, on a line of its own below 480 px. */
const labelStyle = css({
  fontWeight: 'var(--font-weight-medium)',

  '@container (width < 480px)': { gridColumn: '1 / -1' },
})

/** What a `DetailRow` holds: its name, in the first column. */
export function DetailRowLabel(handle: Handle<DetailRowLabelProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[labelStyle, mix]} />
  }
}
