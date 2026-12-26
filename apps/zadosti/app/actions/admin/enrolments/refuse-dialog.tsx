import type { Handle } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { DeclineForm } from '../../../domain/decision-form.ts'
import { clockTime } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import { dialogFormStyle } from '../../../ui/dialog-form-style.ts'
import { SENDING_MAIL } from '../requests/decision-words.ts'
import { CHECKING_ACCEPTANCE, REFUSAL_OBSTRUCTED, type RefusalObstacle } from './roster-words.ts'
import { type OpenedRequest, requestHref } from '../requests/queue-view.ts'

export type RefuseDialogProps = {
  contactEmail: string
  form: DeclineForm
  /** An acceptance nobody confirmed is asked about before the refusal is written (`22m`). */
  isUnconfirmed: boolean
  /** What kept the refusal that was sent from being written; the reason stands. */
  obstacle: RefusalObstacle | null
  opened: OpenedRequest
}

const PROBLEMS = {
  long: tied`Zkraťte důvod na nejvýš 1\u00a0000 znaků.`,
  missing: tied`Napište důvod pro zájemce.`,
} as const

/** _Nepřijmout_ (`22f`): the reason, sent to the applicant word for word once it is stored. */
export function RefuseDialog(handle: Handle<RefuseDialogProps>) {
  return () => {
    let { contactEmail, form, isUnconfirmed, obstacle, opened } = handle.props
    let problem = form.errors.reason

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Nepřijmout do redakce`}</DialogTitle>
        {/* A whole page loads (`data-rmx-document`), so that after an error page the browser's step
            back finds the reason written: within the page, the send leaves no step to go back to. */}
        <form
          action={requestHref(opened, routes.admin.enrolments.refuse)}
          data-rmx-document
          method="post"
          mix={dialogFormStyle}
          noValidate
        >
          <CsrfField />
          <DialogBody>
            {obstacle === null ? null : (
              <div autofocus role="alert" tabIndex={-1}>
                <Callout tone="error">
                  <CalloutTitle>{REFUSAL_OBSTRUCTED}</CalloutTitle>
                  {obstacle === 'unanswered'
                    ? tied`Zkuste to později. Publikace neodpověděla. Není jasné, zda se dřívější přijetí zapsalo. Nepřijetí se nezapsalo a e-mail neodešel. Důvod zůstal vyplněný.`
                    : tied`Zkuste to po ${clockTime(obstacle.landsUntil)}. V Publikaci zatím přijetí není zapsané, ale ještě se může zapsat. Nepřijetí se nezapsalo a e-mail neodešel. Důvod zůstal vyplněný.`}
                </Callout>
              </div>
            )}
            <DialogText>{tied`Rozhodnutí ani důvod nejde později změnit.`}</DialogText>
            <Field
              error={problem === undefined ? undefined : PROBLEMS[problem]}
              hint={
                <>
                  {tied`Aplikace odešle důvod beze změn na `}
                  <EmailAddress email={contactEmail} />.
                </>
              }
              id="enrolment-refusal-reason"
            >
              <FieldLabel>{tied`Důvod pro zájemce`}</FieldLabel>
              <FieldTextarea
                autofocus={obstacle === null ? true : undefined}
                defaultValue={form.values.reason}
                name="reason"
                rows={5}
              />
            </Field>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{ href: requestHref(opened), label: 'Zrušit' }}
              label={tied`Nepřijmout a poslat e-mail`}
              pendingLabel={isUnconfirmed ? CHECKING_ACCEPTANCE : SENDING_MAIL}
              tone="danger"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
