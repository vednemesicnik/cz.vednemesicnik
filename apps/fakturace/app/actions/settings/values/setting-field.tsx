import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import type { Handle } from 'remix/component'

import type { SettingField as FieldOfSetting } from '../../../domain/setting.ts'

export type SettingFieldProps = {
  error: string | undefined
  field: FieldOfSetting
  hasFocus: boolean
  value: string
}

/** One field of a value of Settings: a line, a text of more lines, or a choice. */
export function SettingField(handle: Handle<SettingFieldProps>) {
  return () => {
    let { error, field, hasFocus, value } = handle.props

    if (field.kind === 'choice') {
      return (
        <FieldGroup error={error} hint={field.hint}>
          <FieldGroupLegend>{field.label}</FieldGroupLegend>
          <RadioRowGroup>
            {field.options.map((option) => (
              <RadioRow
                autofocus={(hasFocus && option.value === value) || undefined}
                checked={option.value === value}
                name={field.name}
                value={option.value}
              >
                {option.label}
                <RadioRowDetail>{option.detail}</RadioRowDetail>
              </RadioRow>
            ))}
          </RadioRowGroup>
        </FieldGroup>
      )
    }

    let control = { autofocus: hasFocus || undefined, name: field.name }
    return (
      <Field
        error={error}
        hint={field.hint}
        isRequired={field.kind === 'text' ? field.isRequired : undefined}
      >
        <FieldLabel>{field.label}</FieldLabel>
        {field.kind === 'long-text' ? (
          <FieldTextarea {...control} rows={field.rows ?? 3} value={value} />
        ) : (
          <FieldInput
            {...control}
            autocomplete="off"
            inputMode={field.isNumeric === true ? 'numeric' : undefined}
            min={field.type === 'number' ? 1 : undefined}
            type={field.type}
            value={value}
          />
        )}
      </Field>
    )
  }
}
