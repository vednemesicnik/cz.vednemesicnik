import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { FIELDS } from '../../domain/meeting-form.ts'
import { onDay } from '../../domain/time.ts'
import { routes } from '../../routes.ts'

/** `14i`: the new last day of voting, as a refused send brought it back. */
export type ExtendQuestion = {
  error?: string
  kind: 'extend'
  /** The last day the field offers: the day before the nearest date still to come. */
  lastDay: Temporal.PlainDate
  today: Temporal.PlainDate
  value: string
}

export type ExtendDialogProps = { meetingKey: string; question: ExtendQuestion }

/* The whole dialog is one form, and keeps the dialog's own spacing between its parts. */
const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

const dateStyle = css({ maxInlineSize: '200px' })

/**
 * _Prodloužit hlasování_ (`14i`; copy `xyxwdvnn`): one date, empty, its upper bound said before it
 * is refused. Focus starts in the field: the dialog destroys nothing and asks for one value.
 */
export function ExtendDialog(handle: Handle<ExtendDialogProps>) {
  return () => {
    let { meetingKey, question } = handle.props
    return (
      <Dialog maxWidth="520px">
        {/* A whole page loads (`data-rmx-document`): `autofocus` on a refused date only takes effect
            when a document loads. */}
        <form
          action={routes.meetings.extend.href({ key: meetingKey })}
          data-rmx-document
          method="post"
          mix={formStyle}
          noValidate
        >
          <CsrfField />
          <DialogTitle>Prodloužit hlasování</DialogTitle>
          <DialogBody>
            <DialogText>
              {tied`Po prodloužení mohou pozvaní znovu hlasovat nebo změnit svůj hlas. Dosavadní hlasy zůstanou uložené. O prodloužení se e-mail neposílá.`}
            </DialogText>
            <Field
              error={question.error}
              hint={tied`Nejpozději ${onDay(question.lastDay)}, den před nejbližším nadcházejícím termínem.`}
              id="deadline"
              isRequired
            >
              <FieldLabel>Hlasovat do</FieldLabel>
              <FieldInput
                autofocus
                defaultValue={question.value}
                max={question.lastDay.toString()}
                min={question.today.toString()}
                mix={dateStyle}
                name={FIELDS.deadline}
                type="date"
              />
            </Field>
          </DialogBody>
          <DialogActions>
            <DialogCancel href={routes.meetings.show.href({ key: meetingKey })}>Zpět</DialogCancel>
            <Button size="sm" type="submit">
              Prodloužit hlasování
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
