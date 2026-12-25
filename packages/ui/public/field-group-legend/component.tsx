import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { FieldGroup } from '../field-group/component.tsx'
import { FIELD_LABEL_LOOK } from '../field-label-style.ts'
import { FieldMarks } from '../field-marks/component.tsx'
import { FieldError } from '../field-error/component.tsx'
import { fieldHintStyle } from '../field-note-style.ts'

export type FieldGroupLegendProps = Omit<Props<'legend'>, 'class'>

/* The design system's `.vdm-fieldgroup__legend` in the label's look. It is as wide as its
   text, so the ring of a focused group goes round the words (`34b`). */
const legendStyle = css({
  ...FIELD_LABEL_LOOK,
  marginBottom: '6px',
  padding: 0,
  width: 'fit-content',

  '[data-field-group]:focus-visible > &': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
  },
})

/**
 * The name of a `FieldGroup`, with its mark, and the group's hint and error right under it: the
 * legend has to be the fieldset's first child, so the lines follow it here rather than from the
 * group. Its attributes reach the `<legend>` as they are, a `mix` included.
 */
export function FieldGroupLegend(handle: Handle<FieldGroupLegendProps>) {
  return () => {
    let { error, errorId, hint, hintId, isOptional, isRequired } = handle.context.get(FieldGroup)
    let { children, mix, ...attributes } = handle.props
    return (
      <>
        <legend {...attributes} data-field-group-legend="" mix={[legendStyle, mix]}>
          {children}
          <FieldMarks isOptional={isOptional} isRequired={isRequired} />
        </legend>
        {hint === undefined ? null : (
          <span data-field-hint="" id={hintId} mix={fieldHintStyle}>
            {hint}
          </span>
        )}
        {error === undefined ? null : <FieldError id={errorId}>{error}</FieldError>}
      </>
    )
  }
}
