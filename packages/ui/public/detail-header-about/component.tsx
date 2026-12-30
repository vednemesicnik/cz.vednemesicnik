import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DetailHeaderAboutProps = Omit<Props<'div'>, 'class'>

/*
 * The design system's `.vdm-detail-header__about`. It takes the whole row, so the actions fold
 * under it, but beside a lone `⋯` and in a header of 732 px, where `DetailLayout` gets its second
 * column too.
 */
const aboutStyle = css({
  alignItems: 'center',
  display: 'flex',
  flex: '1 1 100%',
  flexWrap: 'wrap',
  gap: '8px 12px',
  minWidth: 0,

  '[data-detail-header]:has(> [data-detail-header-actions] > :only-child > [data-action-menu]) > &':
    { flexBasis: 0 },
  '@container detail-header (width >= 732px)': { flexBasis: 0, minWidth: '280px' },
})

/**
 * What a `DetailHeader` says of the record: its `PageTitle`, the `StatusTag` beside it, or under
 * it when the two do not fit on one line, and `DetailHeaderFacts` under them. It stands around a
 * title alone as well.
 */
export function DetailHeaderAbout(handle: Handle<DetailHeaderAboutProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-detail-header-about="" mix={[aboutStyle, mix]} />
  }
}
