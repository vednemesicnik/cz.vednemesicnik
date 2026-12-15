import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RadioRowTagProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-radio__tag`. */
const tagStyle = css({
  color: 'var(--link-strong)',
  fontSize: '12px',
  fontWeight: 'var(--font-weight-semibold)',
})

/** One short mark after a `RadioRow`'s name, on a few rows of the group at most. */
export function RadioRowTag(handle: Handle<RadioRowTagProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} data-radio-row-tag="" mix={[tagStyle, mix]} />
  }
}
