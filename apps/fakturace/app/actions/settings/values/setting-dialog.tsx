import { FormDialog } from '@vednemesicnik/ui/form-dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import type { Handle } from 'remix/component'

import type { Setting, SettingErrors, SettingFields } from '../../../domain/setting.ts'
import { routes } from '../../../routes.ts'
import { SettingField } from './setting-field.tsx'

/** A value to change, with its fields as they are stored or as a refused form sent them. */
export type ValueQuestion = {
  /** Where the form posts. */
  action: string
  errors: SettingErrors
  kind: 'value'
  setting: Setting
  values: SettingFields
}

/**
 * The dialog of one value of the association's (`9a`). The focus starts on its first field, after a
 * refusal on the first refused one.
 */
export function SettingDialog(handle: Handle<{ question: ValueQuestion }>) {
  return () => {
    let { action, errors, setting, values } = handle.props.question
    let { fields, title } = setting
    let focused = fields.find(({ name }) => errors[name] !== undefined) ?? fields[0]

    return (
      <FormDialog action={action} noValidate>
        <DialogTitle>{title}</DialogTitle>
        <DialogBody>
          {fields.some((field) => field.kind === 'text' && field.isRequired === true) ? (
            <RequiredLegend />
          ) : null}
          {fields.map((field) => (
            <SettingField
              error={errors[field.name]}
              field={field}
              hasFocus={field === focused}
              value={values[field.name] ?? ''}
            />
          ))}
        </DialogBody>
        <DialogActions>
          <PendingSubmit
            cancel={{ hasFocus: false, href: routes.settings.index.href(), label: 'Zpět' }}
            label="Uložit"
            pendingLabel="Ukládá se…"
            size="sm"
          />
        </DialogActions>
      </FormDialog>
    )
  }
}
