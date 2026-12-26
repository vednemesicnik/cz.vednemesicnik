import type { Handle } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../../routes.ts'
import { dialogFormStyle } from '../../../ui/dialog-form-style.ts'
import { type OpenedRequest, requestHref } from '../requests/queue-view.ts'

export type SentDialogProps = { contactEmail: string; opened: OpenedRequest; year: number }

/**
 * `21c`: the last check before the request is deleted. Only the person knows that the confirmation
 * went, so the dialog repeats the year and the address. Focus starts on _Zrušit_, so Enter on
 * arrival deletes nothing.
 */
export function SentDialog(handle: Handle<SentDialogProps>) {
  return () => {
    let { contactEmail, opened, year } = handle.props
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Označit potvrzení jako odeslané?`}</DialogTitle>
        <form
          action={requestHref(opened, routes.admin.donations.markSent)}
          method="post"
          mix={dialogFormStyle}
        >
          <CsrfField />
          <DialogBody>
            <DialogText>
              {tied`Pokračujte, jen když už potvrzení za rok ${year} odešlo na `}
              <EmailAddress email={contactEmail} />
              {tied`. Aplikace dárci nic neposílá.`}
            </DialogText>
            <DialogText>
              <strong>{tied`Žádost se smaže se všemi údaji a historií.`}</strong>{' '}
              {tied`Smazání nejde vrátit.`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{
                hasFocus: true,
                href: requestHref(opened),
                label: 'Zrušit',
              }}
              label={tied`Označit a smazat žádost`}
              pendingLabel={tied`Maže se…`}
              tone="danger"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
