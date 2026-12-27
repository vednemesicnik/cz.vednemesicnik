import type { Handle, Props } from 'remix/component'

import { recordItemStyle, recordRowStyle } from '../record-row-style.ts'

/** Everything a `<div>` takes but a class, since the look is the row's own. */
export type UnlinkedRecordRowProps = Omit<Props<'div'>, 'class'>

/**
 * A record of a `RecordList` that leads nowhere, since nothing more is left of it: the parts of a
 * `RecordRow`, its title quieter. Its `RecordRowTag` says why there is nothing to open, and its
 * `RecordRowNote` stands whole. A record the person may not open does not belong in the list.
 */
export function UnlinkedRecordRow(handle: Handle<UnlinkedRecordRowProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return (
      <li mix={recordItemStyle}>
        <div {...attributes} data-record-row="" data-unlinked="" mix={[recordRowStyle, mix]} />
      </li>
    )
  }
}
