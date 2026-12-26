import type { Handle } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../../routes.ts'
import { dialogFormStyle } from '../../../ui/dialog-form-style.ts'
import { type OpenedRequest, requestHref } from '../requests/queue-view.ts'

export type CloseDialogProps = { name: string; opened: OpenedRequest }

/**
 * `23i`: the last check before an application is deleted without an admission. It repeats the
 * applicant's name, since on a phone the dialog covers the page's heading. Focus starts on
 * _Zrušit_, so Enter on arrival deletes nothing.
 */
export function CloseDialog(handle: Handle<CloseDialogProps>) {
  return () => {
    let { name, opened } = handle.props
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Uzavřít přihlášku bez přijetí?`}</DialogTitle>
        <form
          action={requestHref(opened, routes.admin.memberships.close)}
          method="post"
          mix={dialogFormStyle}
        >
          <CsrfField />
          <DialogBody>
            <DialogText>
              {tied`Žadatel: `}
              <strong>{name}</strong>
            </DialogText>
            <DialogText>
              <strong>{tied`Přihláška se i s prohlášením hned smaže.`}</strong>{' '}
              {tied`Smazání nejde vrátit. Aplikace žadateli nic nepošle.`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{
                hasFocus: true,
                href: requestHref(opened),
                label: 'Zrušit',
              }}
              label={tied`Uzavřít a smazat`}
              pendingLabel={tied`Maže se…`}
              tone="danger"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
