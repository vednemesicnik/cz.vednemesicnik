import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { FieldMarks } from '../field-marks/component.tsx'
import { FIELD_LABEL_LOOK } from '../field-label-style.ts'
import { Field } from '../field/component.tsx'

export type FieldLabelProps = Omit<Props<'label'>, 'class' | 'for'>

const labelStyle = css(FIELD_LABEL_LOOK)

/**
 * The label of a `Field`, with the asterisk or `(nepovinné)` the field asks for. Its attributes
 * reach the `<label>` as they are, a `mix` included.
 */
export function FieldLabel(handle: Handle<FieldLabelProps>) {
  return () => {
    let { controlId, isOptional, isRequired } = handle.context.get(Field)
    let { children, mix, ...attributes } = handle.props
    return (
      <label {...attributes} data-field-label="" for={controlId} mix={[labelStyle, mix]}>
        {children}
        <FieldMarks isOptional={isOptional} isRequired={isRequired} />
      </label>
    )
  }
}
