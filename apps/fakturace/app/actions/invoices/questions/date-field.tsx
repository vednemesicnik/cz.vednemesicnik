import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { css, type Handle } from 'remix/component'

export type DateFieldProps = {
  error?: string
  /** What the day decides. */
  hint?: string
  label: string
  /** The last day that can be chosen, for what has already happened. */
  max?: Temporal.PlainDate
  name: string
  value: string
}

const dateStyle = css({ maxWidth: '200px' })

/** The day of an act, in its dialog. A refused one has the focus. */
export function DateField(handle: Handle<DateFieldProps>) {
  return () => {
    let { error, hint, label, max, name, value } = handle.props
    return (
      <Field error={error} hint={hint} id={`act-${name}`} isRequired>
        <FieldLabel>{label}</FieldLabel>
        <FieldInput
          autofocus={error === undefined ? undefined : true}
          max={max?.toString()}
          mix={dateStyle}
          name={name}
          type="date"
          value={value}
        />
      </Field>
    )
  }
}
