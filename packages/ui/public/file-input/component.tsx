import type { Handle, Props } from 'remix/component'

import { Field } from '../field/component.tsx'

export type FileInputProps = Omit<
  Props<'input'>,
  'aria-describedby' | 'aria-invalid' | 'class' | 'id' | 'list' | 'role' | 'type'
>

/**
 * The file input of a `Field`, inside the `DropZone` that hides it and draws its focus: named by
 * the field's label, described by its error and hint, `required` and invalid as the field says.
 */
export function FileInput(handle: Handle<FileInputProps>) {
  return () => {
    let { controlId, describedBy, isInvalid, isRequired } = handle.context.get(Field)
    let { required, ...attributes } = handle.props
    return (
      <input
        {...attributes}
        aria-describedby={describedBy}
        aria-invalid={isInvalid ? 'true' : undefined}
        id={controlId}
        required={isRequired || required === true || undefined}
        type="file"
      />
    )
  }
}
