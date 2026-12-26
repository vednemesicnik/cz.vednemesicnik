import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { DETAIL_COLUMN_LOOK } from '../detail-column-style.ts'

/** Everything a `<aside>` takes but a class, since the look is the column's own. */
export type DetailAsideProps = Omit<Props<'aside'>, 'class'>

const columnStyle = css({
  ...DETAIL_COLUMN_LOOK,

  '@container (width >= 732px)': {
    '[data-detail-layout] > &': { gridColumn: 2, gridRow: 1 },
  },
})

/** The column of a `DetailLayout` with the thing's facts, one `DetailSection` under another. */
export function DetailAside(handle: Handle<DetailAsideProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <aside {...attributes} data-detail-aside="" mix={[columnStyle, mix]} />
  }
}
