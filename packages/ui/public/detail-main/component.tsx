import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { DETAIL_COLUMN_LOOK } from '../detail-column-style.ts'

/** Everything a `<div>` takes but a class, since the look is the column's own. */
export type DetailMainProps = Omit<Props<'div'>, 'class'>

const columnStyle = css({
  ...DETAIL_COLUMN_LOOK,

  '@container (width >= 732px)': {
    '[data-detail-layout] > &': { gridColumn: 1, gridRow: 1 },
  },
})

/** The column of a `DetailLayout` with the thing's texts, one `DetailSection` under another. */
export function DetailMain(handle: Handle<DetailMainProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-detail-main="" mix={[columnStyle, mix]} />
  }
}
