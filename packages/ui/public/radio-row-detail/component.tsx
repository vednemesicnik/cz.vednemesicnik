import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RadioRowDetailProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-radio__detail`: a line of its own in the row's wrapping body. */
const detailStyle = css({
  color: 'var(--text-secondary)',
  flexBasis: '100%',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-regular)',
  lineHeight: 1.4,
  minWidth: 0,
})

/** What people choose a `RadioRow` by, under its name. */
export function RadioRowDetail(handle: Handle<RadioRowDetailProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} data-radio-row-detail="" mix={[detailStyle, mix]} />
  }
}
