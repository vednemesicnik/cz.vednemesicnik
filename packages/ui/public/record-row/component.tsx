import type { Handle, Props } from 'remix/component'

import { recordItemStyle, recordRowStyle } from '../record-row-style.ts'

/** Everything an `<a>` takes but a class, since the look is the row's own, and a role: a row stays a link. */
export type RecordRowProps = Omit<Props<'a'>, 'class' | 'role'> & { href: string }

/**
 * One record of a `RecordList`, wholly one link with nothing else to press inside: a
 * `RecordRowTitle`, a `RecordRowMeta` and, where the rows of the list differ by it, a
 * `RecordRowTag`. Its attributes reach the `<a>`. A record with no page is an `UnlinkedRecordRow`.
 */
export function RecordRow(handle: Handle<RecordRowProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return (
      <li mix={recordItemStyle}>
        <a {...attributes} data-record-row="" mix={[recordRowStyle, mix]} />
      </li>
    )
  }
}
