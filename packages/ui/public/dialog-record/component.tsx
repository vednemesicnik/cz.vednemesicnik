import type { Handle, RemixNode } from 'remix/component'

import { dialogSubjectStyle } from '../dialog-subject-look.ts'

export type DialogRecordProps = {
  /** What tells the record from others of the name. */
  children: RemixNode
  name: string
}

/**
 * The record a question is about, first in its `DialogBody`: its name over what tells it apart, an
 * amount or a date. A person or a group with an address is a `DialogSubject`.
 */
export function DialogRecord(handle: Handle<DialogRecordProps>) {
  return () => {
    let { children, name } = handle.props
    return (
      <p data-dialog-record="" mix={dialogSubjectStyle}>
        <strong>{name}</strong>
        <span>{children}</span>
      </p>
    )
  }
}
