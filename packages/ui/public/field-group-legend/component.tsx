import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { FieldGroup } from '../field-group/component.tsx'
import { FIELD_LABEL_LOOK } from '../field-label-style.ts'
import { FieldMarks } from '../field-marks/component.tsx'
import { fieldErrorStyle, fieldHintStyle } from '../field-note-style.ts'

/* The design system's `.vdm-fieldgroup__legend` in the label's look. */
const legendStyle = css({ ...FIELD_LABEL_LOOK, marginBottom: '6px', padding: 0 })

/**
 * The name of a `FieldGroup`, with its mark, and the group's hint and error right under it: the
 * legend has to be the fieldset's first child, so the lines follow it here rather than from the
 * group.
 */
export function FieldGroupLegend(handle: Handle<{ children?: RemixNode }>) {
  return () => {
    let { error, errorId, hint, hintId, isOptional, isRequired } = handle.context.get(FieldGroup)
    return (
      <>
        <legend data-field-group-legend="" mix={legendStyle}>
          {handle.props.children}
          <FieldMarks isOptional={isOptional} isRequired={isRequired} />
        </legend>
        {hint === undefined ? null : (
          <span data-field-hint="" id={hintId} mix={fieldHintStyle}>
            {hint}
          </span>
        )}
        {error === undefined ? null : (
          <span data-field-error="" id={errorId} mix={fieldErrorStyle}>
            {error}
          </span>
        )}
      </>
    )
  }
}
