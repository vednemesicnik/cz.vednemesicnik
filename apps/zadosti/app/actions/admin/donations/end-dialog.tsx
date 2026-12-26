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
import { routes } from '../../../routes.ts'
import { dialogFormStyle } from '../../../ui/dialog-form-style.ts'
import { type OpenedRequest, requestHref } from '../requests/queue-view.ts'

export type EndDialogProps = {
  contactEmail: string
  form: DeclineForm
  /** The mail service did not take the e-mail: nothing was deleted, and the reason stands. */
  isUnsent: boolean
  /** Where the donor's answer comes. */
  mailbox: string
  opened: OpenedRequest
}

const PROBLEMS = {
  long: tied`Zkraťte důvod na nejvýš 1\u00a0000 znaků.`,
  missing: tied`Napište důvod pro dárce.`,
} as const

/**
 * `21d`: the donation was not found. The reason goes to the donor word for word, and only once
 * the mail service took it is the request deleted, so a failed e-mail stays here, over a request
 * that waits on, and the next step is the same button.
 */
export function EndDialog(handle: Handle<EndDialogProps>) {
  return () => {
    let { contactEmail, form, isUnsent, mailbox, opened } = handle.props
    let problem = form.errors.reason

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Ukončit žádost bez potvrzení?`}</DialogTitle>
        <form
          action={requestHref(opened, routes.admin.donations.end)}
          method="post"
          mix={dialogFormStyle}
          noValidate
        >
          <CsrfField />
          <DialogBody>
            {isUnsent ? (
              <div autofocus role="alert" tabIndex={-1}>
                <Callout tone="error">
                  <CalloutTitle>{tied`E-mail se nepodařilo odeslat`}</CalloutTitle>
                  {tied`Zkuste to znovu. Žádost čeká dál a nic se nesmazalo.`}
                </Callout>
              </div>
            ) : null}
            <DialogText>
              {tied`Aplikace pošle dárci důvod e-mailem. Pokud se odeslání podaří, smaže žádost se všemi údaji a historií. Smazání nejde vrátit.`}
            </DialogText>
            <Field
              error={problem === undefined ? undefined : PROBLEMS[problem]}
              hint={
                <>
                  {tied`Aplikace odešle důvod beze změn na `}
                  <EmailAddress email={contactEmail} />
                  {tied`. Odpověď dárce přijde na `}
                  <EmailAddress email={mailbox} />.
                </>
              }
              id="donation-end-reason"
            >
              <FieldLabel>{tied`Důvod pro dárce`}</FieldLabel>
              <FieldTextarea
                autofocus={isUnsent ? undefined : true}
                defaultValue={form.values.reason}
                name="reason"
                rows={5}
              />
            </Field>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{ href: requestHref(opened), label: 'Zrušit' }}
              label={tied`Odeslat důvod a smazat`}
              pendingLabel={tied`Odesílá se e-mail…`}
              tone="danger"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
