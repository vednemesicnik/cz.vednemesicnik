import type { Handle } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { NameForm, NameProblem } from '../../../domain/request-form.ts'
import { routes } from '../../../routes.ts'
import { type OpenedRequest, requestHref } from './queue-view.ts'

export type NameDialogProps = {
  form: NameForm
  /** The most characters each of the two may have. */
  maxLength: number
  opened: OpenedRequest
  /** What the correction changes beyond the request. */
  text: string
}

function nameProblemText(
  field: 'firstName' | 'lastName',
  problem: NameProblem,
  maxLength: number,
): string {
  if (problem === 'missing')
    return field === 'firstName' ? tied`Napište jméno.` : tied`Napište příjmení.`
  return field === 'firstName'
    ? tied`Zkraťte jméno na nejvýš ${maxLength} znaků.`
    : tied`Zkraťte příjmení na nejvýš ${maxLength} znaků.`
}

/** `20k`, `22c`: the name and the surname over the request, each with its own error. */
export function NameDialog(handle: Handle<NameDialogProps>) {
  return () => {
    let { form, maxLength, opened, text } = handle.props
    let firstError = (['firstName', 'lastName'] as const).find((field) => form.errors[field])

    function field(name: 'firstName' | 'lastName', label: string) {
      let problem = form.errors[name]
      return (
        <Field
          error={problem === undefined ? undefined : nameProblemText(name, problem, maxLength)}
          isRequired
        >
          <FieldLabel>{label}</FieldLabel>
          <FieldInput
            autocomplete="off"
            autofocus={(firstError ?? 'firstName') === name ? true : undefined}
            name={name}
            value={form.values[name]}
          />
        </Field>
      )
    }

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>Opravit jméno</DialogTitle>
        {/* A whole page loads (`data-rmx-document`), so that after an error page the browser's step
            back returns to this dialog. The name is typed again: a browser does not restore a field
            with `autocomplete="off"`. */}
        <form
          action={requestHref(opened, routes.admin.requests.correctName)}
          data-rmx-document
          method="post"
          noValidate
        >
          <CsrfField />
          <DialogBody>
            <DialogText>{text}</DialogText>
            <RequiredLegend />
            {field('firstName', 'Jméno')}
            {field('lastName', 'Příjmení')}
          </DialogBody>
          <DialogActions>
            <DialogCancel href={requestHref(opened)}>Zrušit</DialogCancel>
            <Button size="sm" type="submit">
              Uložit jméno
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
