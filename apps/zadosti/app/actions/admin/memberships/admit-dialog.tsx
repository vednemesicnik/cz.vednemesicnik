import type { Handle } from 'remix/component'
import { css } from 'remix/component'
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
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  type AdmissionForm,
  DECIDED_ON_FIELD,
  type DecidedOnProblem,
  type DecisionDays,
} from '../../../domain/admission-form.ts'
import { calendarDay } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import { dialogFormStyle } from '../../../ui/dialog-form-style.ts'
import { type OpenedRequest, requestHref } from '../requests/queue-view.ts'

export type AdmitDialogProps = {
  applicant: { email: string; name: string }
  days: DecisionDays
  form: AdmissionForm
  /** Google wrote nothing of the recording that was sent; the date stands. */
  isRefused: boolean
  opened: OpenedRequest
}

/* `.day` in `23-Prihlasky-spolek-rozhodnuti.dc.html`. */
const dayStyle = css({ maxWidth: '200px' })

function problemText(problem: DecidedOnProblem, { first }: DecisionDays): string {
  switch (problem) {
    case 'early':
      return tied`Zadejte datum od ${calendarDay(first)}, kdy byla přihláška odeslána.`
    case 'late':
      return tied`Zadejte dnešní nebo dřívější datum.`
    case 'missing':
      return tied`Zadejte datum rozhodnutí valného shromáždění.`
  }
}

/**
 * _Zapsat přijetí_ (`23e`): the day of the assembly's decision and what the recording does. The
 * field starts empty, since the app does not know when the assembly met and today is seldom it.
 */
export function AdmitDialog(handle: Handle<AdmitDialogProps>) {
  return () => {
    let { applicant, days, form, isRefused, opened } = handle.props
    let problem = form.errors.decidedOn
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Zapsat přijetí do spolku`}</DialogTitle>
        {/* A whole page loads (`data-rmx-document`), so that after an error page the browser's step
            back finds the date entered: within the page, the send leaves no step to go back to. */}
        <form
          action={requestHref(opened, routes.admin.memberships.admit)}
          data-rmx-document
          method="post"
          mix={dialogFormStyle}
          noValidate
        >
          <CsrfField />
          <DialogBody>
            {isRefused ? (
              <div autofocus role="alert" tabIndex={-1}>
                <Callout tone="error">
                  <CalloutTitle>{tied`Přijetí se nezapsalo`}</CalloutTitle>
                  {tied`Zkuste to znovu. Google zápis nepřijal. Nic se nezměnilo a e-mail neodešel.`}
                </Callout>
              </div>
            ) : null}
            <DialogText>
              {tied`Žadatel: `}
              <strong>{applicant.name}</strong>
              <br />
              <EmailAddress email={applicant.email} />
            </DialogText>
            <Field
              error={problem === undefined ? undefined : problemText(problem, days)}
              hint={tied`Nejdřív v den odeslání přihlášky (${calendarDay(days.first)}), nejpozději dnes.`}
              id="membership-decided-on"
              isRequired
            >
              <FieldLabel>{tied`Datum rozhodnutí valného shromáždění`}</FieldLabel>
              <FieldInput
                autofocus={isRefused ? undefined : true}
                defaultValue={form.values.decidedOn}
                max={days.last.toString()}
                min={days.first.toString()}
                mix={dayStyle}
                name={DECIDED_ON_FIELD}
                type="date"
              />
            </Field>
            <DialogText>
              {tied`Aplikace uloží prohlášení na sdílený disk, zapíše řádek do tabulky členů a pošle žadateli e-mail o přijetí. Přihláška se tu potom smaže.`}
            </DialogText>
            <DialogText>
              <strong>{tied`Přijetí nejde v aplikaci vzít zpět.`}</strong>
            </DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{ href: requestHref(opened), label: 'Zrušit' }}
              label={tied`Zapsat a poslat e-mail`}
              pendingLabel={tied`Zapisuje se přijetí…`}
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
