import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { FieldMarks } from '../field-marks/component.tsx'
import { FIELD_LABEL_LOOK } from '../field-label-style.ts'
import { Field } from '../field/component.tsx'

const labelStyle = css(FIELD_LABEL_LOOK)

/** The label of a `Field`, with the asterisk or `(nepovinné)` the field asks for. */
export function FieldLabel(handle: Handle<{ children?: RemixNode }>) {
  return () => {
    let { controlId, isOptional, isRequired } = handle.context.get(Field)
    return (
      <label data-field-label="" for={controlId} mix={labelStyle}>
        {handle.props.children}
        <FieldMarks isOptional={isOptional} isRequired={isRequired} />
      </label>
    )
  }
}
