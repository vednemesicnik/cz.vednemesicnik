import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { selectStyle } from '../field-control-style.ts'
import { Field } from '../field/component.tsx'
import { IconChevronDown } from '../icon-chevron-down/component.tsx'

export type FieldSelectProps = Omit<
  Props<'select'>,
  'aria-describedby' | 'aria-invalid' | 'class' | 'id' | 'multiple' | 'role' | 'size'
>

/* The design system's `.vdm-field__select`. */
const boxStyle = css({ display: 'flex', minWidth: 0, position: 'relative' })

/* `.vdm-field__select-icon`; a press on it opens the list, as on the rest of the field. */
const iconStyle = css({
  color: 'var(--text-secondary)',
  insetInlineEnd: '12px',
  pointerEvents: 'none',
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
})

/**
 * The choice of one option from a list, the design system's `SelectField`: a native single
 * `<select>` with the input's look and the system's chevron, named by its field's label, described
 * by its error and hint, and invalid as the field says. Its attributes, a `mix` included, reach the
 * `<select>`, its `<option>`s as children.
 *
 * For five options and more, or fewer where the usual one is chosen in advance; two to four short
 * ones are radios. What the app can tell is chosen in advance, and what it cannot starts at an
 * option with an empty value, _Vyberte…_, in a field that `isRequired`.
 */
export function FieldSelect(handle: Handle<FieldSelectProps>) {
  return () => {
    let { controlId, describedBy, isInvalid, isRequired } = handle.context.get(Field)
    let { mix, required, ...attributes } = handle.props
    return (
      <div data-field-select="" mix={boxStyle}>
        <select
          {...attributes}
          aria-describedby={describedBy}
          aria-invalid={isInvalid ? 'true' : undefined}
          data-invalid={isInvalid ? '' : undefined}
          id={controlId}
          mix={[selectStyle, mix]}
          required={isRequired || required === true || undefined}
        />
        <IconChevronDown mix={iconStyle} />
      </div>
    )
  }
}
