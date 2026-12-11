import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type BrandHeadEndProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-brandhead__end`: pushed to the row's end, its `strong` on a line of
   its own. An address there is never cut short and breaks anywhere. */
const endStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.35,
  marginInlineStart: 'auto',
  minWidth: 0,
  overflowWrap: 'anywhere',
  textAlign: 'end',
  '& strong': {
    color: 'var(--text-primary)',
    display: 'block',
    fontWeight: 'var(--font-weight-semibold)',
  },
})

/**
 * The end of a `BrandHead`: whose the page is, `Hlasujete jako <strong>…</strong>`. It carries no
 * link or action.
 */
export function BrandHeadEnd(handle: Handle<BrandHeadEndProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <span {...attributes} data-brand-head-end="" mix={[endStyle, mix]}>
        {children}
      </span>
    )
  }
}
